import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, ArrowDownToLine, ArrowRight, Check, CheckCheck, ChevronDown, ChevronUp, Circle, CircleHelp, Copy, Download, FilePlus2, FolderOpen, Headphones, Keyboard, Layers2, ListMusic, Loader2, Maximize2, Minus, Music2, PanelLeftClose, PanelLeftOpen, Play, Plus, Redo2, Repeat2, Save, Search, Settings2, ShieldCheck, SlidersHorizontal, Sparkles, Square, Timer, Trash2, Undo2, Upload, X } from 'lucide-react';
import { engine, type PlayPosition } from './audio/engine';
import { download, encodeAudio, renderAudio } from './audio/export';
import { exportGodot } from './audio/godot-export';
import type { Voice } from './audio/samples';
import { Modal } from './components/Modal';
import { GodotHelp } from './components/GodotHelp';
import { PatternGrid, bounds, TRACK_COLORS } from './components/PatternGrid';
import { Piano } from './components/Piano';
import { Scope } from './components/Scope';
import { LibraryTree } from './components/LibraryTree';
import { instrumentFor, instrumentsFor, LIBRARY, VSCO_LIBRARY } from './data/instruments';
import { blankPattern, createProject, MOODS, type Mood } from './data/templates';
import { inScale, NOTE_NAMES, noteName, PIANO_KEYS, rowSeconds } from './lib/music';
import { CHORD_PROGRESSIONS, COLUMN_FILLS, columnFillRows } from './data/column-fills';
import { fillPatternColumn, repeatPatternCell, setPatternInstrument, shiftPatternColumn, type InstrumentScope } from './lib/edit-pattern';
import { importSample, portableProject, validateProject } from './lib/project-file';
import { listProjects } from './lib/storage';
import { useStudio } from './lib/use-studio';
import type { Category, Cell, Cursor, SavedProject } from './types';

type Dialog = 'new' | 'help' | 'godot-help' | 'export' | 'projects' | 'mix' | 'licenses' | 'import-sample' | null;
const CATEGORIES: ('All' | Category)[] = ['All', 'Drums', 'Bass', 'Synthwave', 'Chiptune', 'Cyberpunk', 'Strings', 'Atmosphere', 'Keys', 'Acoustic', 'FX', 'Custom'];
const prettyTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const filename = (name: string) => name.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 80) || 'soundtrack';

export default function App() {
  const studio = useStudio();
  const { project, editor, setEditor, commit, projectRef, editorRef } = studio;
  const [dialog, setDialog] = useState<Dialog>(null);
  const [helpFromExport, setHelpFromExport] = useState(false);
  const [category, setCategory] = useState<'All' | Category>('All');
  const [search, setSearch] = useState('');
  const [selection, setSelection] = useState<Cursor>();
  const [instrumentScopes, setInstrumentScopes] = useState<Record<number, InstrumentScope>>({});
  const [mode, setMode] = useState<'pattern' | 'song'>('pattern');
  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [recording, setRecording] = useState(false);
  const [count, setCount] = useState(0);
  const [repeat, setRepeat] = useState(true);
  const [position, setPosition] = useState<PlayPosition>();
  const [pressed, setPressed] = useState(new Set<number>());
  const [notice, setNotice] = useState('');
  const [libraryOpen, setLibraryOpen] = useState(() => window.innerWidth > 700);
  const [arrangementOpen, setArrangementOpen] = useState(() => window.innerWidth > 980);
  const [savedProjects, setSavedProjects] = useState<SavedProject[]>([]);
  const [exportFormat, setExportFormat] = useState<'wav' | 'mp3' | 'godot'>('wav');
  const [exportTarget, setExportTarget] = useState<'pattern' | 'song'>('pattern');
  const [exportLoop, setExportLoop] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState('');
  const [exportProgress, setExportProgress] = useState(0);
  const [exportName, setExportName] = useState('');
  const [sampleRoot, setSampleRoot] = useState(60);
  const [sampleFile, setSampleFile] = useState<File>();
  const [tempoDraft, setTempoDraft] = useState<string | null>(null);
  const [patternNameDraft, setPatternNameDraft] = useState<{ id: string, name: string } | null>(null);
  const patternNameDraftRef = useRef(patternNameDraft);
  const clipboard = useRef<(Cell | null)[][]>([]);
  const keyNotes = useRef(new Map<string, number>());
  const held = useRef(new Map<number, { voice?: Voice; released: boolean; row?: number; track: number; patternId: string }>());
  const fileInput = useRef<HTMLInputElement>(null);
  const gridFocus = useRef(false);
  const abortExport = useRef<AbortController | undefined>(undefined);
  const playingRef = useRef(false), recordRef = useRef(false), pendingPlay = useRef(0);
  const positionRef = useRef<PlayPosition | undefined>(undefined);
  const row = editor.cursor.row, track = editor.cursor.track;
  const pattern = project.patterns.find(p => p.id === editor.patternId) ?? project.patterns[0];
  const selectedInstrument = instrumentFor(project, editor.instrument) ?? LIBRARY[0];
  const allInstruments = useMemo(() => instrumentsFor(project), [project.customSamples]);
  const visibleInstruments = useMemo(() => allInstruments.filter(i => (category === 'All' || i.category === category) && `${i.name} ${i.category} ${i.description ?? ''} ${i.tags?.join(' ') ?? ''}`.toLowerCase().includes(search.toLowerCase())), [allInstruments, category, search]);
  positionRef.current = position;

  const inform = useCallback((message: string) => setNotice(message), []);
  useEffect(() => { if (notice) { const timer = setTimeout(() => setNotice(''), 6000); return () => clearTimeout(timer); } }, [notice]);
  useEffect(() => { setInstrumentScopes({}); }, [project.id]);
  useEffect(() => {
    const valid = project.patterns.some(p => p.id === editor.patternId);
    if (!valid || editor.cursor.track >= project.trackCount) setEditor(e => ({ ...e, patternId: valid ? e.patternId : project.patterns[0].id, cursor: { ...e.cursor, track: Math.min(e.cursor.track, project.trackCount-1) } }));
  }, [project, editor.patternId, editor.cursor.track, setEditor]);

  const releaseAll = useCallback(() => {
    for (const note of held.current.keys()) {
      const item = held.current.get(note)!; item.released = true;
      item.voice?.stop(engine.context?.currentTime ?? 0);
      if (recordRef.current && item.row !== undefined) {
        const end = engine.recordingRow(projectRef.current.bpm);
        if (end !== undefined) commit(draft => {
          const pat = draft.patterns.find(p=>p.id===item.patternId);
          const at = end === item.row ? (end+1)%64 : end;
          if (pat && (!pat.rows[at][item.track] || pat.rows[at][item.track]?.note===-1)) pat.rows[at][item.track]={note:-1,instrument:editorRef.current.instrument,volume:75};
        });
      }
    }
    held.current.clear(); setPressed(new Set());
  }, [commit, projectRef, editorRef]);
  const stop = useCallback(() => {
    pendingPlay.current++;
    releaseAll(); engine.stop(); setPlaying(false); setRecording(false); setLoadingAudio(false); setCount(0);
    playingRef.current = false; recordRef.current = false; setPosition(undefined);
  }, [releaseAll]);
  useEffect(() => () => { engine.stop(); abortExport.current?.abort(); }, []);
  useEffect(() => {
    window.addEventListener('blur', releaseAll);
    const visibility = () => { if (document.visibilityState === 'hidden') { stop(); } };
    document.addEventListener('visibilitychange', visibility);
    return () => { window.removeEventListener('blur', releaseAll); document.removeEventListener('visibilitychange', visibility); };
  }, [releaseAll, stop]);

  const play = useCallback(async (record = false, forceMode?: 'pattern' | 'song') => {
    if (playingRef.current || loadingAudio) { stop(); return; }
    const token = ++pendingPlay.current;
    const chosenMode = record ? 'pattern' : forceMode ?? mode;
    if (record) setMode('pattern');
    if (forceMode) setMode(forceMode);
    setLoadingAudio(true);
    try {
      await engine.start(() => projectRef.current, chosenMode, editorRef.current.patternId, repeat,
        record ? editorRef.current.cursor.track : undefined,
        p => { setPosition(p); }, () => { setPlaying(false); setRecording(false); playingRef.current = false; recordRef.current = false; setPosition(undefined); }, setCount, () => editorRef.current.metronome);
      if (pendingPlay.current !== token) return;
      setPlaying(true); setRecording(record); playingRef.current = true; recordRef.current = record;
    } catch (error) { if (pendingPlay.current === token) { inform(String(error)); stop(); } }
    finally { if (pendingPlay.current === token) setLoadingAudio(false); }
  }, [loadingAudio, stop, mode, repeat, projectRef, editorRef, inform]);

  const writeCell = useCallback((cell: Cell | null, at?: Cursor, targetPattern?: string) => {
    const current = editorRef.current;
    const cursor = at ?? current.cursor;
    commit(draft => {
      const pat = draft.patterns.find(p => p.id === (targetPattern ?? current.patternId));
      if (pat) pat.rows[cursor.row][cursor.track] = cell;
    });
  }, [commit, editorRef]);
  const noteDown = useCallback(async (note: number) => {
    const e = editorRef.current, p = projectRef.current;
    if (held.current.has(note)) return;
    if (e.scaleLock && !inScale(note, p.scale.root, p.scale.mode) && instrumentFor(p, e.instrument)?.category !== 'Drums') {
      inform('That note is outside the scale. Turn off “In-key only” to play every note.'); return;
    }
    const recordingRow = recordRef.current ? engine.recordingRow(p.bpm) : undefined;
    if (recordRef.current && recordingRow === undefined) return;
    const item = { released: false, row: recordingRow, track: e.cursor.track, patternId: e.patternId, voice: undefined as Voice | undefined };
    // Preview can play chords; writing and live recording use one voice per track.
    if (e.editMode || recordRef.current || held.current.has(-2)) releaseAll();
    held.current.set(note, item); setPressed(new Set(held.current.keys()));
    if (recordRef.current && recordingRow !== undefined) {
      writeCell({ note, instrument: e.instrument, volume: 75 }, { ...e.cursor, row: recordingRow });
    } else if (e.editMode) {
      writeCell({ note, instrument: e.instrument, volume: 75 });
      setEditor(previous => ({ ...previous, cursor: { ...previous.cursor, row: (previous.cursor.row + previous.step) % 64 } }));
      setSelection(undefined);
    }
    try {
      item.voice = await engine.preview(p, e.instrument, note, e.cursor.track);
      if (item.released) item.voice.stop(engine.context!.currentTime);
    } catch (error) {
      inform(String(error));
      if (held.current.get(note) === item) { held.current.delete(note); setPressed(new Set(held.current.keys())); }
    }
  }, [editorRef, projectRef, inform, releaseAll, writeCell, setEditor]);
  const noteUp = useCallback((note: number) => {
    const item = held.current.get(note); if (!item) return;
    item.released = true; item.voice?.stop(engine.context?.currentTime ?? 0);
    if (recordRef.current && item.row !== undefined) {
      const end = engine.recordingRow(projectRef.current.bpm);
      const endRow = end === item.row ? (end + 1) % 64 : end;
      if (endRow !== undefined) {
        const cell = projectRef.current.patterns.find(p => p.id === item.patternId)?.rows[endRow][item.track];
        if (!cell || cell.note === -1) writeCell({ note: -1, instrument: editorRef.current.instrument, volume: 75 }, { row: endRow, track: item.track, field: 0 }, item.patternId);
      }
    }
    held.current.delete(note); setPressed(new Set(held.current.keys()));
  }, [projectRef, editorRef, writeCell]);
  const setCursor = useCallback((cursor: Cursor, extend = false) => {
    if (extend) setSelection(cursor);
    else { setSelection(undefined); setEditor(e => ({ ...e, patternId: playingRef.current && positionRef.current ? positionRef.current.patternId : e.patternId, cursor, instrument: projectRef.current.tracks[cursor.track].instrument })); }
  }, [setEditor, projectRef]);
  const deleteSelection = useCallback(() => {
    const e = editorRef.current, area = bounds(e.cursor, selection);
    commit(draft => { const pat = draft.patterns.find(p => p.id === e.patternId)!;
      for (let r=area.top;r<=area.bottom;r++) for (let t=area.left;t<=area.right;t++) pat.rows[r][t] = null;
    });
  }, [editorRef, selection, commit]);
  const copy = useCallback(() => {
    const e = editorRef.current, area = bounds(e.cursor, selection);
    const pat = projectRef.current.patterns.find(p => p.id === e.patternId)!;
    clipboard.current = structuredClone(pat.rows.slice(area.top, area.bottom+1).map(r => r.slice(area.left,area.right+1)));
    inform(`Copied ${area.bottom-area.top+1} row${area.bottom===area.top?'':'s'}.`);
  }, [editorRef, projectRef, selection, inform]);
  const paste = useCallback(() => {
    if (!clipboard.current.length) return;
    const e = editorRef.current;
    commit(draft => { const pat = draft.patterns.find(p => p.id === e.patternId)!;
      clipboard.current.forEach((r, ri) => r.forEach((cell, ti) => {
        if (ri+e.cursor.row<64 && ti+e.cursor.track<draft.trackCount) pat.rows[ri+e.cursor.row][ti+e.cursor.track] = structuredClone(cell);
      }));
    });
  }, [commit, editorRef]);

  const repeatNote = (every: 2 | 4 | 8) => {
    if (playing || loadingAudio) return;
    const e = editorRef.current, pat = projectRef.current.patterns.find(p => p.id === e.patternId)!;
    if (!pat.rows[e.cursor.row][e.cursor.track] || e.cursor.row >= pat.rows.length - 1) return;
    let copies = 0;
    commit(draft => { copies = repeatPatternCell(draft, e.patternId, e.cursor, every); });
    setSelection(undefined);
    document.querySelector<HTMLDivElement>('.pattern-grid')?.focus({ preventScroll:true });
    inform(`Repeat updated: every ${every} rows, ${copies} copies in this track. Undo to restore.`);
  };
  const fillColumn = (trackIndex: number, id: string, progression = 'pop') => {
    if (playing || loadingAudio) return;
    const fill = COLUMN_FILLS.find(item => item.id === id);
    if (!fill) return;
    const patternId = editorRef.current.patternId;
    const harmonic = fill.group !== 'Drums';
    commit(draft => { fillPatternColumn(draft, patternId, trackIndex, columnFillRows(id, draft.scale, harmonic ? progression : 'pop'), fill.instrument); });
    setSelection(undefined);
    document.querySelector<HTMLDivElement>('.pattern-grid')?.focus({ preventScroll: true });
    const name = CHORD_PROGRESSIONS.find(item => item.id === progression)?.name;
    inform(harmonic && name ? `${fill.name} filled this column in ${name}. Undo to restore.` : `${fill.name} filled this column. Undo to restore.`);
  };
  const shiftColumn = (direction: -1 | 1) => {
    if (playing || loadingAudio) return;
    const e = editorRef.current;
    const notes = projectRef.current.patterns.find(p => p.id === e.patternId)!.rows.flatMap(row => {
      const cell = row[e.cursor.track];
      return cell && cell.note >= 0 ? [cell.note] : [];
    });
    const delta = direction * 12;
    if (!notes.length || notes.some(note => note + delta < 0 || note + delta > 119)) return;
    commit(draft => { shiftPatternColumn(draft, e.patternId, e.cursor.track, direction); });
    inform(`This column moved ${direction > 0 ? 'up' : 'down'} one octave. Undo to restore.`);
  };

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (target.matches('input,textarea,select,[contenteditable="true"]') || dialog || studio.welcome) return;
      const modifier = event.metaKey || event.ctrlKey;
      if (event.repeat && ['Space','Enter','Escape'].includes(event.code)) return;
      if (event.code==='Slash' && !event.shiftKey && !modifier) { event.preventDefault(); setLibraryOpen(true); document.querySelector<HTMLInputElement>('[aria-label="Search sounds"]')?.focus(); return; }
      if (modifier && event.code === 'KeyS') { event.preventDefault(); void studio.flush(); return; }
      if (modifier && event.code === 'KeyZ') { event.preventDefault(); event.shiftKey ? studio.redo() : studio.undo(); return; }
      if (modifier && event.code === 'KeyY') { event.preventDefault(); studio.redo(); return; }
      if (modifier && event.code === 'KeyC') { event.preventDefault(); copy(); return; }
      if (modifier && event.code === 'KeyV') { event.preventDefault(); paste(); return; }
      if (modifier && event.code === 'KeyX') { event.preventDefault(); copy(); deleteSelection(); return; }
      if (modifier && event.code === 'KeyA') { event.preventDefault(); setSelection({ ...editorRef.current.cursor, row: -1 }); return; }
      if (event.code === 'Space') { event.preventDefault(); void play(false, event.shiftKey ? 'song' : undefined); return; }
      if (event.code === 'Escape') { stop(); setSelection(undefined); return; }
      if (event.code === 'Enter') { event.preventDefault(); if (event.shiftKey) void play(true); else setEditor(e => ({ ...e, editMode: !e.editMode })); return; }
      if (event.key === '?') { setDialog('help'); return; }
      if (event.code === 'BracketLeft' || event.code === 'BracketRight') {
        event.preventDefault(); setEditor(e => ({ ...e, octave: Math.max(1,Math.min(7,e.octave+(event.code==='BracketRight'?1:-1))) })); return;
      }
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab','PageUp','PageDown','Home','End'].includes(event.code)) {
        event.preventDefault();
        const current = event.shiftKey && selection && selection.row >= 0 ? selection : editorRef.current.cursor;
        let { row:r, track:t, field:f } = current;
        if (event.code === 'ArrowUp') r = Math.max(0,r-1);
        if (event.code === 'ArrowDown') r = Math.min(63,r+1);
        if (event.code === 'PageUp') r = Math.max(0,r-16);
        if (event.code === 'PageDown') r = Math.min(63,r+16);
        if (event.code === 'Home') r=0;
        if (event.code === 'End') r=63;
        if (event.code === 'ArrowLeft') { if (f>0) f--; else if(t>0){t--;f=2;} }
        if (event.code === 'ArrowRight') { if(f<2) f++; else if(t<projectRef.current.trackCount-1){t++;f=0;} }
        if (event.code === 'Tab') { t = (t+(event.shiftKey?-1:1)+projectRef.current.trackCount)%projectRef.current.trackCount; f=0; }
        setCursor({row:r,track:t,field:f}, event.shiftKey && event.code!=='Tab'); return;
      }
      if (event.code === 'Delete' || event.code === 'Backspace') {
        event.preventDefault(); deleteSelection();
        if(event.code==='Backspace') { setSelection(undefined); setEditor(e=>({...e,cursor:{...e.cursor,row:Math.max(0,e.cursor.row-1)}})); }
        return;
      }
      if (event.code === 'Backquote') { event.preventDefault(); writeCell({ note:-1, instrument:editorRef.current.instrument, volume:75 }); return; }
      const e = editorRef.current;
      if (gridFocus.current && e.cursor.field===2 && /^[0-9]$/.test(event.key)) {
        event.preventDefault(); const cell = projectRef.current.patterns.find(p => p.id===e.patternId)!.rows[e.cursor.row][e.cursor.track];
        if (cell) writeCell({ ...cell, volume: Math.min(100,(cell.volume%10)*10+Number(event.key)) }); return;
      }
      if (!modifier && !event.altKey && PIANO_KEYS[event.code] !== undefined) {
        event.preventDefault(); if (!event.repeat) { const note=(e.octave+1)*12+PIANO_KEYS[event.code]; void noteDown(note); keyNotes.current.set(event.code,note); }
      }
    };
    const keyup = (event: KeyboardEvent) => {
      const note=keyNotes.current.get(event.code); if(note===undefined)return;
      keyNotes.current.delete(event.code);noteUp(note);
    };
    window.addEventListener('keydown',keydown); window.addEventListener('keyup',keyup);
    return () => { window.removeEventListener('keydown',keydown); window.removeEventListener('keyup',keyup); };
  }, [dialog, studio, copy, paste, deleteSelection, play, stop, setEditor, selection, editorRef, projectRef, setCursor, writeCell, noteDown, noteUp]);

  const instrumentScope = (index: number): InstrumentScope => instrumentScopes[index] ?? 'same';
  const applyInstrument = (index: number, id: string, scope: InstrumentScope) => {
    const current = editorRef.current, project = projectRef.current;
    const pat = project.patterns.find(p => p.id === current.patternId)!;
    const selected = pat.rows[current.cursor.row][index];
    const match = selected && selected.note >= 0 ? selected.instrument : undefined;
    const rows = scope === 'one' ? [pat.rows[current.cursor.row]] : pat.rows;
    if (project.tracks[index].instrument !== id || rows.some(row => {
      const cell = row[index];
      return cell && cell.note >= 0 && cell.instrument !== id && (scope !== 'same' || cell.instrument === match);
    })) {
      commit(draft => setPatternInstrument(draft, current.patternId, { ...current.cursor, track:index }, id, scope));
      return true;
    }
    return false;
  };
  const chooseInstrument = (id: string, preview = false) => {
    if (!preview) {
      if (playing || loadingAudio) return inform('Stop playback to change instruments. Use the preview button to audition a sound.');
      setSelection(undefined);
      setEditor(e => ({ ...e, instrument:id }));
      applyInstrument(track, id, instrumentScope(track));
    }
    if (preview) {
      const instrument = instrumentFor(projectRef.current, id)!;
      releaseAll(); const item = { released:false, voice:undefined as Voice|undefined, track, patternId:pattern.id };
      held.current.set(-2,item);
      void engine.preview(projectRef.current,id,instrument.rootNote,track).then(voice => {
        item.voice = voice; voice.stop(engine.context!.currentTime+(instrument.loop?3:Math.min(3,instrument.duration??1.2))); if(item.released) voice.stop(engine.context!.currentTime);
      }).catch(error=>inform(String(error)));
    }
  };
  const toggleInstrumentScope = (index: number) => {
    if (playing || loadingAudio) return;
    const next = ({ one: 'same', same: 'all', all: 'one' } as const)[instrumentScope(index)];
    setInstrumentScopes(previous => ({ ...previous, [index]: next }));
    setSelection(undefined);
    setEditor(e => ({ ...e, cursor:{ ...e.cursor, track:index, field:0 } }));
    if (next === 'one') return inform(`Track ${index+1}: library choices now change one note at a time.`);
    releaseAll();
    const changed = applyInstrument(index, editorRef.current.instrument, next);
    inform(next === 'all'
      ? changed ? `Track ${index+1}: selected sound applied to all notes in this pattern. Undo to restore.` : `Track ${index+1}: library choices now change all notes in this column, in the current pattern.`
      : changed ? `Track ${index+1}: selected sound applied to every matching note in this column. Undo to restore.` : `Track ${index+1}: library choices now change notes that use the same sound as the selected row.`);
  };
  const selectPattern = (id: string) => { stop(); setSelection(undefined); setEditor(e => ({ ...e, patternId:id, cursor:{ ...e.cursor,row:0 } })); };
  const newPattern = () => {
    if(project.patterns.length>=128) return inform('This project already has 128 patterns.');
    stop(); const pat=blankPattern(`Pattern ${String(project.patterns.length+1).padStart(2,'0')}`);
    commit(draft=>{draft.patterns.push(pat);}); setEditor(e=>({...e,patternId:pat.id,cursor:{...e.cursor,row:0}}));
  };
  const duplicatePattern = (id: string) => {
    if(playing) return;
    if(project.patterns.length>=128) return inform('This project already has 128 patterns.');
    const source=project.patterns.find(p=>p.id===id); if(!source) return;
    stop(); const pat={...structuredClone(source),id:crypto.randomUUID(),name:`${source.name.slice(0,100)} copy`};
    commit(draft=>{draft.patterns.push(pat);}); setEditor(e=>({...e,patternId:pat.id,cursor:{...e.cursor,row:0}}));
  };
  const rememberPatternName = (draft: { id: string, name: string } | null) => { patternNameDraftRef.current = draft; setPatternNameDraft(draft); };
  const renamePattern = (id: string, name: string) => commit(draft => { const item = draft.patterns.find(pattern => pattern.id === id); if (item && item.name !== name) item.name = name; });
  const deletePattern = (id: string) => {
    if(playing||project.order.includes(id)||project.patterns.length<2) return;
    stop(); const index=project.patterns.findIndex(p=>p.id===id);
    const fallback=project.patterns[index+1]?.id??project.patterns[index-1]?.id;
    commit(draft=>{draft.patterns=draft.patterns.filter(p=>p.id!==id);});
    if(editor.patternId===id&&fallback) setEditor(e=>({...e,patternId:fallback,cursor:{...e.cursor,row:0}}));
    setSelection(undefined);
  };
  const startNew = async (mood: Mood) => { stop(); setSelection(undefined); if(await studio.replace(createProject(mood))) { setDialog(null); inform('Your soundtrack starts here. Press Space to listen.'); } };
  const openProjects = async () => { try { await studio.flush(); setSavedProjects(await listProjects()); setDialog('projects'); } catch(error) { inform(String(error)); } };
  const saveFile = async () => {
    try { download(await portableProject(projectRef.current),`${filename(projectRef.current.title)}.trackr`,'application/json'); inform('Project downloaded, including all used samples.'); }
    catch(error){inform(String(error));}
  };
  const loadFile = async (file?: File) => {
    if(!file)return;
    try {
      if(file.size>64_000_000)throw new Error('Choose a project smaller than 64 MB.');
      const loaded=validateProject(JSON.parse(await file.text()));
      // Imported files receive a new identity, preserving the autosaved original.
      loaded.id=crypto.randomUUID();stop();if(await studio.replace(loaded)) {setDialog(null);inform('Project opened.');}
    }catch(error){inform(String(error));}
  };
  const runExport = async () => {
    if (abortExport.current) return;
    const controller = new AbortController(); abortExport.current = controller;
    const name = `${filename(projectRef.current.title)}${exportLoop ? '-loop' : ''}.${exportFormat === 'godot' ? 'zip' : exportFormat}`;
    setExporting(true); setExportProgress(0); setExportStatus('Preparing export…'); setExportName(name); setNotice('');
    setDialog(null);
    let lastProgressAt = 0, lastStatus = '';
    const progress = (update: { progress: number; status: string }) => {
      const now = performance.now();
      if (!controller.signal.aborted && (update.status !== lastStatus || update.progress === 1 || now - lastProgressAt >= 100)) {
        lastProgressAt = now; lastStatus = update.status;
        setExportProgress(update.progress); setExportStatus(update.status);
      }
    };
    try {
      const snapshot = structuredClone(projectRef.current);
      const ids = exportTarget === 'pattern' ? [editorRef.current.patternId] : snapshot.order;
      let bytes: Blob | ArrayBuffer;
      if (exportFormat === 'godot') bytes = await exportGodot(snapshot, ids, exportLoop, progress, controller.signal);
      else {
        const audio = await renderAudio(snapshot, ids, exportLoop, progress, controller.signal);
        bytes = await encodeAudio(audio, exportFormat, progress, controller.signal);
      }
      if (controller.signal.aborted) return;
      download(bytes, name, exportFormat === 'godot' ? 'application/zip' : exportFormat === 'wav' ? 'audio/wav' : 'audio/mpeg');
      inform(`Export ready: ${name}`);
    } catch (error) { if (!controller.signal.aborted) inform(String(error)); }
    finally {
      if (abortExport.current === controller) {
        abortExport.current = undefined; setExporting(false); setExportStatus('');
      }
    }
  };
  const closeDialog = () => setDialog(null);
  const openGodotHelp = (fromExport = false) => { releaseAll(); setHelpFromExport(fromExport); setDialog('godot-help'); };
  const columnNotes = pattern.rows.flatMap(row => { const cell = row[track]; return cell && cell.note >= 0 ? [cell.note] : []; });
  const canLowerColumn = columnNotes.length > 0 && columnNotes.every(note => note >= 12);
  const canRaiseColumn = columnNotes.length > 0 && columnNotes.every(note => note <= 107);
  const columnOctaveTitle = (direction: -1 | 1, allowed: boolean) => !columnNotes.length ? 'This column has no notes.' : allowed ? `${direction < 0 ? 'Lower' : 'Raise'} every note in this column by one octave` : `A note in this column is already as ${direction < 0 ? 'low' : 'high'} as it can go.`;
  const displayedPattern = playing && position ? project.patterns.find(p=>p.id===position.patternId)??pattern : pattern;
  const totalTime=project.order.length*64*rowSeconds(project.bpm);
  const elapsed=position?((mode==='song'?position.order*64:0)+position.row)*rowSeconds(project.bpm):0;

  return <div className="studio-shell" onFocusCapture={event=>{ if(!(event.target as HTMLElement).closest('.pattern-grid'))gridFocus.current=false; }}>
    <header className="app-header"><div className="header-identity"><a className="brand" href="#" aria-label="jam.trackr" onClick={e=>e.preventDefault()}><img className="brand-wordmark" src="/jam-trackr.svg" alt="jam.trackr" width="183" height="33"/></a></div>
      <nav className="project-actions" aria-label="Project actions"><button className="text-button" onClick={()=>{releaseAll();setDialog('new');}}><FilePlus2 size={15}/>New project</button><button className="text-button" onClick={()=>void openProjects()}><FolderOpen size={15}/>My projects</button><button className="text-button" onClick={()=>void saveFile()}><Download size={15}/>Save file</button></nav>
      <div className="header-actions"><button className={`save-status ${studio.saveState}`} onClick={()=>void studio.flush()} title={studio.saveError || 'Your project is saved in this browser'}>{studio.saveState==='saving'?<Loader2 size={13} className="spin"/>:studio.saveState==='error'?<Save size={13}/>:<CheckCheck size={14}/>}<span>{studio.saveState==='saving'?'Saving…':studio.saveState==='error'?'Save failed · retry':'All changes saved'}</span></button><span className="header-rule"/><button className="icon-button" aria-label="Keyboard shortcuts" onClick={()=>setDialog('help')}><Keyboard size={19}/></button><button className="icon-button godot-help-button" aria-label="Help: Godot integration" title="Help · Godot integration" onClick={()=>openGodotHelp()}><CircleHelp size={19}/></button><button className="button export-button" disabled={exporting} onClick={()=>{releaseAll();setDialog('export');}}>{exporting ? <Loader2 size={16} className="spin"/> : <ArrowDownToLine size={16}/>}Export</button></div>
    </header>

    <section className="transport" aria-label="Playback controls"><div className="transport-buttons"><button className={`play-button ${playing?'is-playing':''}`} onClick={()=>void play()} aria-label={playing?'Stop playback':'Play'} disabled={loadingAudio}>{loadingAudio?<Loader2 size={21} className="spin"/>:playing?<Square size={18} fill="currentColor"/>:<Play size={20} fill="currentColor"/>}</button><button className={`record-button ${recording?'recording':''}`} aria-label="Record into selected track" title="Record into selected track · Shift+Enter" onClick={()=>void play(true)} disabled={loadingAudio}><Circle size={16} fill="currentColor"/></button><button className={`metronome-button ${editor.metronome?'active':''}`} aria-label="Metronome" aria-pressed={editor.metronome} title="Click on every beat while recording. Toggle before or during recording; the four-beat count-in stays on." onClick={()=>setEditor(e=>({...e,metronome:!e.metronome}))} onKeyDown={event=>{if(event.code==='Space'||event.code==='Enter')event.stopPropagation();}}><Timer size={17}/><span>Metronome</span></button></div>
      <div className="transport-mode segmented"><button className={mode==='pattern'?'selected':''} onClick={()=>{stop();setMode('pattern');}}>Pattern</button><button className={mode==='song'?'selected':''} onClick={()=>{stop();setMode('song');}}>Song</button></div>
      <button className={`icon-button loop-button ${repeat?'is-on':''}`} aria-label="Repeat playback" aria-pressed={repeat} disabled={playing} onClick={()=>setRepeat(!repeat)}><Repeat2 size={19}/></button><span className="transport-rule"/>
      <label className="tempo-control"><span className="eyebrow">TEMPO</span><span><input aria-label="Tempo BPM" type="number" inputMode="numeric" min={40} max={240} step={1} value={tempoDraft ?? project.bpm} disabled={playing} onFocus={e=>{setTempoDraft(String(project.bpm));e.currentTarget.select();}} onChange={e=>{const text=e.target.value;setTempoDraft(text);const value=Number(text);if(Number.isInteger(value)&&value>=40&&value<=240&&value!==projectRef.current.bpm)commit(d=>{d.bpm=value;});}} onBlur={e=>{const value=Number((e.target as HTMLInputElement).value);if(Number.isInteger(value)&&value>=40&&value<=240&&value!==projectRef.current.bpm)commit(d=>{d.bpm=value;});setTempoDraft(null);}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter')e.currentTarget.blur();}}/><small>BPM</small></span></label>
      <label className="scale-control"><span className="eyebrow">KEY & SCALE</span><span><select aria-label="Root key" value={project.scale.root} onChange={e=>commit(d=>{d.scale.root=Number(e.target.value);})}>{NOTE_NAMES.map((n,i)=><option key={n} value={i}>{n}</option>)}</select><select aria-label="Scale" value={project.scale.mode} onChange={e=>commit(d=>{d.scale.mode=e.target.value as 'minor'|'major';})}><option value="minor">Minor</option><option value="major">Major</option></select></span></label>
      <button className={`scale-lock ${editor.scaleLock?'active':''}`} aria-pressed={editor.scaleLock} title={editor.scaleLock?'Scale lock is on: notes outside the selected scale are disabled. Click to unlock all notes.':'All notes are playable. Enable to restrict notes to the selected scale.'} onClick={()=>setEditor(e=>({...e,scaleLock:!e.scaleLock}))}><Sparkles size={14}/>In-key only</button>
      <div className="transport-spacer"/><Scope playing={playing}/><div className="time-display"><span>{count>0?`IN ${count}`:prettyTime(elapsed)}</span><small>{mode==='song'?prettyTime(totalTime):'64 ROWS'}</small></div><span className={`audio-status ${playing?'active':''}`} title={playing?'Audio engine playing':'Ready to play'}><i/><i/><i/><i/></span>
    </section>

    <main className={`workspace ${libraryOpen?'':'library-collapsed'} ${arrangementOpen?'':'arrangement-collapsed'}`}>
      <aside className="sound-library"><div className="panel-title"><h2><Headphones size={16}/>Sound library</h2><span className="count-badge">{allInstruments.length}</span><button className="icon-button library-close" aria-label="Close sound library" onClick={()=>setLibraryOpen(false)}><X size={16}/></button></div>
        <div className="search-box"><Search size={15}/><input placeholder="Sound, mood, texture…" aria-label="Search sounds" value={search} onChange={e=>setSearch(e.target.value)}/>{search&&<button className="icon-button" aria-label="Clear sound search" onClick={()=>setSearch('')}><X size={13}/></button>}<kbd>/</kbd></div>
        <label className="sample-type-filter"><span>Type</span><select aria-label="Sample type" value={category} onChange={e=>setCategory(e.target.value as 'All' | Category)}>{CATEGORIES.filter(c=>c!=='Custom'||project.customSamples.length>0).map(c=><option key={c} value={c}>{c==='All'?'All sounds':c}</option>)}</select></label>
        {visibleInstruments.length===0?<div className="library-list"><div className="empty-state"><Search size={22}/><p>No sounds found.</p><button className="text-button" onClick={()=>{setSearch('');setCategory('All');}}>Clear filters</button></div></div>:<LibraryTree instruments={visibleInstruments} category={category} search={search} selected={selectedInstrument} selectionHint={`Apply to ${instrumentScope(track)==='all'?`all notes in track ${track+1}`:instrumentScope(track)==='one'?`the selected note in track ${track+1}`:`notes matching the selected row in track ${track+1}`} (current pattern)`} onChoose={chooseInstrument}/>}
        <button className="import-sample" onClick={()=>{setSampleFile(undefined);setDialog('import-sample');}}><Plus size={16}/>Import your own sample<span>WAV</span></button>
      </aside>

      <section className="editor-panel"><div className="editor-topbar"><div className="pattern-title"><button className="icon-button library-toggle" aria-label={libraryOpen?'Hide sound library':'Show sound library'} onClick={()=>setLibraryOpen(!libraryOpen)}>{libraryOpen?<PanelLeftClose size={17}/>:<PanelLeftOpen size={17}/>}</button><span className="pattern-icon"><Layers2 size={17}/></span><div><span className="eyebrow">PATTERN {String(project.patterns.findIndex(p=>p.id===displayedPattern.id)+1).padStart(2,'0')}</span><input aria-label="Pattern name" value={displayedPattern.name} maxLength={100} disabled={playing} onChange={e=>commit(d=>{d.patterns.find(p=>p.id===pattern.id)!.name=e.target.value||'Untitled pattern';})}/></div><span className="pattern-length">4 bars <span>·</span> 64 rows</span></div><div className="editor-top-actions"><button className="icon-button" aria-label="Undo" disabled={!studio.canUndo||playing} onClick={studio.undo}><Undo2 size={16}/></button><button className="icon-button" aria-label="Redo" disabled={!studio.canRedo||playing} onClick={studio.redo}><Redo2 size={16}/></button><span className="header-rule"/><button className="icon-button" aria-label="Mixer" onClick={()=>setDialog('mix')}><SlidersHorizontal size={17}/></button><button className="icon-button" aria-label={arrangementOpen?'Hide song arrangement':'Show song arrangement'} aria-expanded={arrangementOpen} onClick={()=>setArrangementOpen(!arrangementOpen)}><ListMusic size={17}/></button><label className="track-count"><span>Tracks</span><select aria-label="Number of tracks" disabled={playing} value={project.trackCount} onChange={e=>commit(d=>{d.trackCount=Number(e.target.value);})}>{[4,8,12,16].map(n=><option key={n}>{n}</option>)}</select></label></div></div>
        <div className="editor-subbar"><div className="mode-indicator"><button className={`edit-toggle ${editor.editMode?'active':''}`} aria-pressed={editor.editMode} disabled={recording} onClick={()=>setEditor(e=>({...e,editMode:!e.editMode}))}><span/>{recording?'LIVE RECORDING':editor.editMode?'WRITE NOTES':'PREVIEW MODE'}</button><span className="subbar-hint">{recording?count>0?'Get ready…':`Recording track ${track+1}`:editor.editMode?'Play a key to place a note':'Hold multiple keys for chords. Enter to write.'}</span></div><button className="insert-off-button" title="End this track’s sound at the selected row · backtick key (`)" onClick={()=>writeCell({note:-1,instrument:editor.instrument,volume:75})}><Square size={11}/>Insert OFF</button><label className="step-control">Step<select aria-label="Step size" value={editor.step} onChange={e=>setEditor(p=>({...p,step:Number(e.target.value)}))}>{[0,1,2,4,8,16].map(n=><option key={n}>{n}</option>)}</select></label></div>
        <PatternGrid project={project} pattern={displayedPattern} cursor={editor.cursor} selection={selection} playRow={playing&&position?.patternId===displayedPattern.id?position.row:-1} editMode={editor.editMode} editingDisabled={playing||loadingAudio} onCursor={setCursor} onFocus={()=>{gridFocus.current=true;}} onTrack={(i,key)=>commit(d=>{d.tracks[i][key]=!d.tracks[i][key];})} onRename={(i,name)=>commit(d=>{d.tracks[i].name=name;})} instrumentScopes={instrumentScopes} onInstrumentScope={toggleInstrumentScope} onRepeat={repeatNote} onFill={fillColumn}/>
        <div className="grid-footer"><span><span className="cursor-dot"/>Row <b>{String(row).padStart(2,'0')}</b><span className="footer-divider">/</span>Track <b>{String(track+1).padStart(2,'0')}</b><span className="footer-divider">·</span><span className="column-octave"><button className="icon-button" aria-label="Lower this column one octave" title={columnOctaveTitle(-1, canLowerColumn)} disabled={playing||loadingAudio||!canLowerColumn} onClick={()=>shiftColumn(-1)}><Minus size={12}/></button><span>Octave</span><button className="icon-button" aria-label="Raise this column one octave" title={columnOctaveTitle(1, canRaiseColumn)} disabled={playing||loadingAudio||!canRaiseColumn} onClick={()=>shiftColumn(1)}><Plus size={12}/></button></span></span><div><button className="text-button" onClick={copy}><Copy size={12}/>Copy</button><button className="text-button" onClick={paste}>Paste</button><button className="text-button" onClick={deleteSelection}><Trash2 size={12}/>Clear</button><span className="footer-divider">·</span><span>Shift + arrows to select · Ctrl + A for this column</span></div></div>
      </section>

      <aside className="arrangement"><div className="panel-title"><h2><ListMusic size={16}/>Song arrangement</h2><span className="count-badge">{project.order.length}</span></div><p className="panel-description">Your patterns, telling a story.</p><div className="arrangement-heading"><span>PLAY ORDER</span><span>{prettyTime(totalTime)}</span></div>
        <div className="order-list">{project.order.map((id,i)=>{const pat=project.patterns.find(p=>p.id===id)!;return <div key={`${i}-${id}`} className={`order-item ${playing&&mode==='song'&&position?.order===i?'playing':''} ${pattern.id===id?'selected':''}`}><button className="order-select" onClick={()=>selectPattern(id)}><span className="order-number">{String(i+1).padStart(2,'0')}</span><span><strong>{pat.name}</strong><small>Pattern {String(project.patterns.findIndex(p=>p.id===id)+1).padStart(2,'0')} <span>·</span> 4 bars</small></span>{playing&&mode==='song'&&position?.order===i?<AudioLines size={16}/>:<span className="order-blocks"><i/><i/><i/><i/></span>}</button><div className="order-item-actions"><button className="icon-button" disabled={i===0||playing} aria-label={`Move arrangement item ${i+1} up`} onClick={()=>commit(d=>{[d.order[i-1],d.order[i]]=[d.order[i],d.order[i-1]];})}><ChevronUp size={12}/></button><button className="icon-button" disabled={i===project.order.length-1||playing} aria-label={`Move arrangement item ${i+1} down`} onClick={()=>commit(d=>{[d.order[i+1],d.order[i]]=[d.order[i],d.order[i+1]];})}><ChevronDown size={12}/></button><button className="icon-button" disabled={project.order.length===1||playing} aria-label={`Remove arrangement item ${i+1}`} onClick={()=>commit(d=>{d.order.splice(i,1);})}><X size={12}/></button></div></div>;})}</div>
        <div className="add-order"><select aria-label="Pattern to add to arrangement" id="add-pattern" defaultValue=""><option value="" disabled>Add a pattern…</option>{project.patterns.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="icon-button" aria-label="Add pattern to arrangement" disabled={playing} onClick={()=>{const select=document.getElementById('add-pattern') as HTMLSelectElement;if(!select.value)return;if(project.order.length>=256)return inform('Maximum song length: 256 patterns.');commit(d=>{d.order.push(select.value);});}}><Plus size={17}/></button></div>
        <div className="pattern-pool"><div className="arrangement-heading"><span>YOUR PATTERNS</span><button className="icon-button" aria-label="New pattern" disabled={playing} onClick={()=>newPattern()}><Plus size={14}/></button></div>{project.patterns.map(p=>{const used=project.order.includes(p.id);const deleteTitle=used?'This pattern is in the song arrangement. Remove it from the play order to delete it.':'Delete this pattern';return <div className={`pool-item ${pattern.id===p.id?'active':''}`} key={p.id}><button className="pool-select" aria-label={`Select ${p.name}`} onClick={()=>selectPattern(p.id)}><Layers2 size={13}/></button><input className="pool-name" aria-label="Pattern name" value={patternNameDraft?.id===p.id?patternNameDraft.name:p.name} maxLength={100} disabled={playing} onFocus={()=>{if(pattern.id!==p.id)selectPattern(p.id);rememberPatternName({id:p.id,name:p.name});}} onChange={e=>{const name=e.target.value;rememberPatternName({id:p.id,name});if(name)renamePattern(p.id,name);}} onBlur={()=>{const draft=patternNameDraftRef.current;if(draft?.id===p.id&&!draft.name)renamePattern(p.id,'Untitled pattern');if(patternNameDraftRef.current?.id===p.id)rememberPatternName(null);}} onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter')e.currentTarget.blur();}}/><span className="pool-actions"><span className="pool-action" title="Duplicate this pattern"><button className="icon-button" aria-label={`Duplicate ${p.name}`} title="Duplicate this pattern" disabled={playing} onClick={()=>duplicatePattern(p.id)}><Copy size={13}/></button></span><span className="pool-action" title={deleteTitle}><button className="icon-button" aria-label={used?`${p.name} is in the song arrangement. Remove it from the play order to delete it.`:`Delete ${p.name}`} title={deleteTitle} disabled={playing||used} onClick={()=>deletePattern(p.id)}><Trash2 size={13}/></button></span></span></div>;})}</div>
        <div className="quick-tip"><span className="tip-icon"><Sparkles size={16}/></span><strong>A little variation goes a long way.</strong><p>Duplicate a pattern, change a few notes, then add it to your song.</p></div><button className="song-play" onClick={()=>void play(false,'song')}><Play size={13} fill="currentColor"/>Listen to full song<kbd>⇧ Space</kbd></button>
      </aside>
    </main>

    <Piano octave={editor.octave} pressed={pressed} project={project} scaleLock={editor.scaleLock&&selectedInstrument.category!=='Drums'} instrumentName={selectedInstrument.name} onOctave={octave=>setEditor(e=>({...e,octave}))} onPlay={note=>void noteDown(note)} onRelease={noteUp}/>
    <footer className="app-footer"><div className="sample-credits"><span><ShieldCheck size={12}/>Built-in sounds are CC0</span><button onClick={()=>setDialog('licenses')}>Credits</button></div><div><span><kbd>Space</kbd>Play / stop</span><span><kbd>Enter</kbd>Write notes</span><span><kbd>?</kbd>All shortcuts</span></div><span className="local-badge"><ShieldCheck size={12}/>Local-first. Always yours.</span></footer>
    {studio.saveState==='error'&&<div className="save-error" role="alert">Autosave couldn't finish. Your last saved version is safe.<button onClick={()=>void studio.flush()}>Retry</button><button onClick={()=>void saveFile()}>Download project</button></div>}
    {exporting&&<aside className="export-progress" aria-label="Export">
      <div className="export-progress-heading"><span><Loader2 size={16} className="spin"/><strong>Exporting {exportFormat==='godot'?'Godot sequence':'audio'}</strong></span><button className="text-button" onClick={()=>{setExportStatus('Cancelling…');abortExport.current?.abort();}}>Cancel export</button></div>
      <span className="export-filename" title={exportName}>{exportName}</span>
      <div className="export-progress-status"><span role="status">{exportStatus}</span><span>{Math.round(exportProgress*100)}%</span></div>
      <progress aria-label="Export progress" max={1} value={exportProgress}/>
      <small>You can keep editing while your export is prepared.</small>
    </aside>}
    {notice&&<div className="toast" role="status"><span className="toast-icon"><Check size={15}/></span>{notice}<button className="icon-button" aria-label="Dismiss notification" onClick={()=>setNotice('')}><X size={14}/></button></div>}

    {(studio.welcome||dialog==='new')&&<Modal title={studio.welcome?'Your next world starts with a sound.':'Start something new.'} subtitle="Pick a starting point. Make it your own. No music theory required." wide onClose={()=>{studio.setWelcome(false);setDialog(null);}}><div className="welcome-label"><Sparkles size={14}/>A head start, not a blank page</div><div className="template-grid">{MOODS.map(m=><button className={`template-card mood-${m.id}`} key={m.id} onClick={()=>void startNew(m.id)} style={{'--mood-color':m.color} as React.CSSProperties}><div className="template-art"><span className="template-orbit"/><span className="template-symbol">{m.symbol}</span><span className="template-play"><Play size={16} fill="currentColor"/></span></div><div className="template-card-body"><span className="eyebrow">{m.label} <span>·</span> {m.bpm} BPM</span><strong>{m.name}</strong><p>{m.description}</p></div></button>)}</div><div className="welcome-bottom"><button className="button secondary" onClick={()=>void startNew('blank')}><Plus size={15}/>Start from scratch</button><button className="text-button" onClick={()=>fileInput.current?.click()}><Upload size={14}/>Open a .trackr file</button><span><ShieldCheck size={13}/>Autosaved in your browser</span></div></Modal>}
    {dialog==='help'&&<Modal title="Your keyboard is the instrument." subtitle="A few shortcuts. A whole soundtrack." onClose={closeDialog}><div className="shortcut-list">{[['Z–M / Q–U','Play two octaves; hold keys in preview for chords'],['Enter','Switch between preview and writing'],['Space / Esc','Play or stop'],['Shift + Space','Play your full song'],['Shift + Enter','Record the selected track (4-beat count-in)'],['Arrow keys / Tab','Move through rows, fields and tracks'],['Shift + arrows','Select a block'],['Ctrl / Cmd + A','Select every row in the current column'],['Page Up / Down','Move 16 rows'],['[ / ]','Change octave'],['` (backtick)','Insert OFF at the selected row'],['Delete','Clear selected cells'],['Backspace','Clear and move one row up'],['Ctrl / Cmd + C, X, V','Copy, cut and paste'],['Ctrl / Cmd + Z / Shift + Z','Undo / redo'],['Ctrl / Cmd + S','Save now']].map(([key,text])=><div key={key}><kbd>{key}</kbd><span>{text}</span></div>)}</div><div className="help-note"><Sparkles size={17}/><p><b>New to trackers?</b> A pattern has 64 rows, read from top to bottom. Pick a sound, press Enter, then play a key to place a note. Sustain sounds keep playing through empty rows. To end one, select a later row in the same track and click Insert OFF, or press the backtick key (`). “In-key only” helps the melody stay in tune.</p></div><p className="small-print">Pick sounds in the library. Each track header has a One / All / Same switch. Same is the default: it changes only the notes that use the same sound as the selected row. All applies the selected library sound to every note in that column. One changes the selected note. Later library choices keep that rule. Changes affect only the current pattern and can be undone. Preview buttons only audition sounds. Use the repeat icon on the selected row to fill its track every 2, 4 or 8 rows. The library icon in each column header opens drum, bass, melody, and atmosphere loops for that column of the current pattern. A progression select under Bass, Melody, and Atmosphere chooses the chords those loops follow. Drums ignore it. The octave buttons in the pattern footer move every note in the current column up or down one octave. Changing the interval clears matching copies below before rebuilding the rhythm. Click the volume field and type two digits to change a note's volume. Recording captures one note at a time in the selected track. Toggle Metronome beside Record for beat clicks while recording; they are not included in your export.</p></Modal>}
    {dialog==='projects'&&<Modal title="Your soundtracks." subtitle="Saved on this device, in this browser." onClose={closeDialog}><div className="saved-projects">{savedProjects.length===0?<p>No saved projects yet.</p>:savedProjects.map(record=><button key={record.project.id} onClick={async()=>{stop();if(await studio.replace(record)){setDialog(null);setSelection(undefined);}}}><span className="saved-project-icon"><Music2 size={20}/></span><span><strong>{record.project.title}</strong><small>{record.project.trackCount} tracks · {record.project.bpm} BPM · {new Date(record.savedAt).toLocaleString('en-GB')}</small></span>{record.project.id===project.id?<span className="current-badge">OPEN</span>:<ArrowRight size={16}/>}</button>)}</div><div className="modal-actions"><button className="button secondary" onClick={()=>fileInput.current?.click()}><Upload size={15}/>Open project file</button><button className="button primary" onClick={()=>setDialog('new')}><Plus size={15}/>New project</button></div></Modal>}
    {dialog==='mix'&&<Modal title="A little balance." subtitle="Adjust the space each sound takes in your mix." onClose={closeDialog}><div className="mixer-list">{project.tracks.slice(0,project.trackCount).map((t,i)=><div className="mixer-track" key={i}><span style={{color:TRACK_COLORS[i%8]}}>{String(i+1).padStart(2,'0')}</span><strong>{t.name}</strong><label>Volume<input aria-label={`${t.name} volume`} type="range" min="0" max="1" step=".01" value={t.volume} onChange={e=>commit(d=>{d.tracks[i].volume=Number(e.target.value);})}/><small>{Math.round(t.volume*100)}%</small></label><label>Pan<input aria-label={`${t.name} pan`} type="range" min="-1" max="1" step=".05" value={t.pan} onChange={e=>commit(d=>{d.tracks[i].pan=Number(e.target.value);})}/><small>{t.pan===0?'C':`${Math.abs(Math.round(t.pan*100))}${t.pan<0?'L':'R'}`}</small></label></div>)}</div></Modal>}
    {dialog==='godot-help'&&<GodotHelp fromExport={helpFromExport} onClose={()=>setDialog(helpFromExport?'export':null)}/>}
    {dialog==='export'&&<Modal title="Ready for your game." subtitle="Export audio or a playable sample sequence. Nothing gets uploaded." onClose={closeDialog}>
      <div className="export-form">
        <div className="form-label"><span>WHAT TO EXPORT</span><div className="segmented">
          <button className={exportTarget==='pattern'?'selected':''} disabled={exporting} onClick={()=>setExportTarget('pattern')}>Current pattern</button>
          <button className={exportTarget==='song'?'selected':''} disabled={exporting} onClick={()=>setExportTarget('song')}>Full song</button>
        </div></div>
        <div className="form-label"><span>FILE FORMAT</span><div className="format-options">
          {(['wav','mp3','godot'] as const).map(format=><button key={format} className={exportFormat===format?'selected':''} disabled={exporting} onClick={()=>setExportFormat(format)}>
            <span className="format-icon">{format==='godot'?<Layers2 size={22}/>:<AudioLines size={22}/>}</span>
            <strong>{format.toUpperCase()}</strong>
            <small>{format==='wav'?'Lossless · 44.1 kHz / 16-bit':format==='mp3'?'Compact · 192 kbps':'ZIP · samples + sequence'}</small>
            {exportFormat===format&&<Check size={16}/>}
          </button>)}
        </div></div>
        <label className="checkbox-label"><input type="checkbox" checked={exportLoop} disabled={exporting} onChange={e=>setExportLoop(e.target.checked)}/><span>
          <strong>Make it a loop</strong><small>{exportFormat==='godot'?'Repeat the sequence and carry sustained notes across the boundary.':'Keep the exact length and wrap sound tails across the boundary.'}</small>
        </span></label>
        <div className="export-note"><Music2 size={16}/><div>{exportFormat==='godot'?'Play with the TrackrPlayer Godot addon at your chosen BPM or from an external row clock.':exportLoop?'WAV is best for seamless loops in your game engine. MP3 looping depends on the player.':'Song export includes the natural decay of the final notes.'}{exportFormat==='godot'&&<button className="godot-learn-more" onClick={()=>openGodotHelp(true)}>Learn more<ArrowRight size={14}/></button>}</div></div>
        <div className="export-summary"><span>{exportTarget==='pattern'?pattern.name:project.title}</span><span>{exportFormat==='godot'?`${(exportTarget==='pattern'?1:project.order.length)*64} rows`: `${prettyTime((exportTarget==='pattern'?1:project.order.length)*64*rowSeconds(project.bpm))} · Stereo`}</span></div>
        <button className="button primary export-submit" disabled={exporting} onClick={()=>void runExport()}>{exporting?<><Loader2 size={17} className="spin"/>{exportStatus}</>:<><ArrowDownToLine size={17}/>Download {exportFormat==='godot'?'Godot ZIP':exportFormat.toUpperCase()}</>}</button>
      </div>
    </Modal>}
    {dialog==='import-sample'&&<Modal title="Bring your own sound." subtitle="Import a WAV file and play it across the keyboard." onClose={closeDialog}><div className="sample-import-form"><label className="file-drop"><Upload size={28}/><strong>{sampleFile?.name??'Choose a WAV sample'}</strong><span>Up to 25 MB · stored with your project</span><input type="file" accept=".wav,audio/wav" aria-label="Choose WAV sample" onChange={e=>setSampleFile(e.target.files?.[0])}/></label><label className="root-note-label">Original pitch<select aria-label="Sample root note" value={sampleRoot} onChange={e=>setSampleRoot(Number(e.target.value))}>{Array.from({length:96},(_,i)=><option key={i} value={i+12}>{noteName(i+12)}</option>)}</select></label><p className="small-print">Choose the note the original sample plays. For drums and sound effects, C4 is a good starting point.</p><button className="button primary" disabled={!sampleFile} onClick={async()=>{try{const sample=await importSample(sampleFile!,sampleRoot);await engine.unlock();await engine.context!.decodeAudioData(await sampleFile!.arrayBuffer());commit(d=>{d.customSamples.push(sample);d.tracks[track].instrument=sample.id;});setEditor(e=>({...e,instrument:sample.id}));setCategory('Custom');setDialog(null);inform('Sample imported. Play a key to try it.');}catch(error){inform(String(error));}}}><Plus size={16}/>Add to library</button></div></Modal>}
    {dialog==='licenses'&&<Modal title="Good sounds, shared freely." subtitle="Every built-in sample is released under CC0 1.0." onClose={closeDialog}><div className="credits"><h3>Original jam.trackr sounds</h3><p>{LIBRARY.filter(i=>i.source.startsWith('jam.trackr original')).length} synthesized drums, basses, synthwave and cyberpunk textures, chiptune instruments and atmospheric pads. Generated from the included, reproducible scripts. CC0 — use them in your games and music, including commercial projects.</p><h3>Versilian Community Sample Library</h3><p>Eight edited recordings: Steinway piano, concert harp, marimba, glockenspiel, kalimba, alto recorder, acoustic snare and bass drum. Created by Versilian Studios and contributors.</p><a href="https://github.com/sgossner/VCSL" target="_blank" rel="noreferrer">VCSL source & CC0 license ↗</a><h3>VSCO 2 Community Edition</h3><p>{VSCO_LIBRARY.length.toLocaleString()} original WAV recordings streamed on demand from Google Cloud Storage, plus eight bundled, edited string recordings. Search by instrument, articulation or source filename. Original recordings are one-shots; the edited sustained strings have crossfaded loops.</p><a href="https://versilian-studios.com/vsco-community/" target="_blank" rel="noreferrer">VSCO 2 source & CC0 license ↗</a><h3>Korg Minilogue</h3><p>Twelve recordings by Spring Spring: square, triangle and PWM waves, a vibrato blip, plucks, a snarl, a kick, hat, taiko and a noise slice. The PWM pulse loops; the rest are one-shots.</p><a href="https://opengameart.org/content/korg-minilogue-sounds" target="_blank" rel="noreferrer">OpenGameArt source & CC0 license ↗</a><p className="small-print">Your imported samples keep their original rights. Only import sounds you have permission to use.</p><h3>MP3 encoding</h3><p>wasm-media-encoders and LAME. License notices and corresponding source links are included in the project.</p><a href="/THIRD-PARTY-NOTICES.txt" target="_blank" rel="noreferrer">Third-party notices ↗</a></div></Modal>}
    <input type="file" ref={fileInput} accept=".trackr,.json" hidden onChange={event=>{void loadFile(event.target.files?.[0]);event.target.value='';}}/>
    {!studio.ready&&<div className="loading-screen"><AudioLines size={36}/><span>Opening your studio…</span></div>}
  </div>;
}
