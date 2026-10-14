import { useCallback, useEffect, useRef, useState } from 'react';
import { createProject, defaultEditor } from '../data/templates';
import type { Editor, Project, SavedProject } from '../types';
import { restoreProject, saveProject } from './storage';
import { validateProject } from './project-file';

export function useStudio() {
  const [project, setProject] = useState(() => createProject('synthwave'));
  const [editor, setEditor] = useState(() => defaultEditor(project));
  const [ready, setReady] = useState(false);
  const [welcome, setWelcome] = useState(false);
  const [saveState, setSaveState] = useState<'saving' | 'saved' | 'error'>('saved');
  const [saveError, setSaveError] = useState('');
  const [revision, setRevision] = useState(0);
  const projectRef = useRef(project), editorRef = useRef(editor);
  const undoStack = useRef<Project[]>([]), redoStack = useRef<Project[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveSequence = useRef(0);
  projectRef.current = project; editorRef.current = editor;
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const sequence = ++saveSequence.current;
    setSaveState('saving');
    try {
      await saveProject({ project: projectRef.current, editor: editorRef.current, savedAt: Date.now() });
      if (sequence === saveSequence.current) { setSaveState('saved'); setSaveError(''); }
      return true;
    } catch (error) {
      setSaveState('error'); setSaveError(error instanceof Error ? error.message : 'Your browser could not save the project.');
      return false;
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    restoreProject().then(record => {
      if (cancelled) return;
      if (record) {
        validateProject(record.project);
        setProject(record.project); projectRef.current = record.project;
        const fallback = defaultEditor(record.project);
        const stored = record.editor;
        const valid = stored && record.project.patterns.some(p => p.id === stored.patternId) && stored.cursor &&
          stored.cursor.row >= 0 && stored.cursor.row < 64 && stored.cursor.track >= 0 && stored.cursor.track < record.project.trackCount;
        setEditor(valid ? { ...fallback, ...stored, editMode: false } : fallback);
      } else setWelcome(true);
    }).catch(error => { if (!cancelled) { setSaveState('error'); setSaveError(String(error)); setWelcome(true); } })
      .finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (!ready || welcome) return;
    setSaveState('saving');
    timer.current = setTimeout(() => { void flush(); }, 1000);
    return () => clearTimeout(timer.current);
  }, [project, editor, ready, welcome, flush]);
  useEffect(() => {
    if (!ready || welcome) return;
    const save = () => { if (document.visibilityState === 'hidden') void flush(); };
    const unload = (event: BeforeUnloadEvent) => { if (saveState !== 'saved') { void flush(); event.preventDefault(); } };
    document.addEventListener('visibilitychange', save); window.addEventListener('beforeunload', unload);
    return () => { document.removeEventListener('visibilitychange', save); window.removeEventListener('beforeunload', unload); };
  }, [flush, ready, welcome, saveState]);
  const commit = useCallback((mutate: (draft: Project) => void) => {
    const previous = projectRef.current, draft = structuredClone(previous);
    mutate(draft);
    undoStack.current.push(previous); if (undoStack.current.length > 100) undoStack.current.shift();
    redoStack.current = []; projectRef.current = draft; setProject(draft); setRevision(r => r + 1);
  }, []);
  const undo = useCallback(() => {
    const previous = undoStack.current.pop(); if (!previous) return;
    redoStack.current.push(projectRef.current); projectRef.current = previous; setProject(previous); setRevision(r => r + 1);
  }, []);
  const redo = useCallback(() => {
    const next = redoStack.current.pop(); if (!next) return;
    undoStack.current.push(projectRef.current); projectRef.current = next; setProject(next); setRevision(r => r + 1);
  }, []);
  const replace = useCallback(async (record: Project | SavedProject) => {
    if (ready && !welcome && !(await flush())) return false;
    const next = 'project' in record ? record.project : record;
    const nextEditor = 'project' in record ? { ...defaultEditor(next), ...record.editor, editMode: false } : defaultEditor(next);
    undoStack.current = []; redoStack.current = [];
    clearTimeout(timer.current); projectRef.current = next; editorRef.current = nextEditor;
    setProject(next); setEditor(nextEditor); setWelcome(false); setRevision(r => r + 1);
    return true;
  }, [flush, ready, welcome]);
  return { project, editor, setEditor, projectRef, editorRef, ready, welcome, setWelcome, commit, undo, redo, replace, flush,
    saveState, saveError, canUndo: undoStack.current.length > 0, canRedo: redoStack.current.length > 0, revision };
}
