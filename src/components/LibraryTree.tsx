import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Play } from 'lucide-react';
import { buildLibraryTree, folderKeys, instrumentFolders, librarySampleName, type LibraryFolder } from '../lib/library-tree';
import { noteName } from '../lib/music';
import type { Category, Instrument } from '../types';

interface Props {
  instruments: Instrument[];
  category: 'All' | Category;
  search: string;
  selected: Instrument;
  selectionHint: string;
  onChoose: (id: string, preview?: boolean) => void;
}

export function LibraryTree({ instruments, category, search, selected, selectionHint, onChoose }: Props) {
  const tree = useMemo(() => buildLibraryTree(instruments, category), [instruments, category]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const container = useRef<HTMLDivElement>(null);
  const selectedFolders = useMemo(() => folderKeys(instrumentFolders(selected, category)), [selected.id, selected.category, category]);
  const autoExpand = search.trim().length > 0 && instruments.length <= 100;
  useEffect(() => { setExpanded({}); container.current?.scrollTo(0, 0); }, [search, category]);
  useEffect(() => {
    setExpanded(previous => ({ ...previous, ...Object.fromEntries(selectedFolders.map(key => [key, true])) }));
    const frame = requestAnimationFrame(() => container.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [selectedFolders]);

  const contents = (folder: LibraryFolder, depth: number) => <ul className="library-tree-branch">
    {folder.folders.map(child => {
      const open = expanded[child.key] ?? autoExpand;
      return <li className="library-folder" key={child.key}>
        <button className="library-folder-toggle" aria-expanded={open} title={child.name} style={{ paddingLeft: 7 + depth * 12 }} onClick={() => setExpanded(previous => ({ ...previous, [child.key]: !open }))}>
          {open ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}<span>{child.name}</span><small aria-hidden="true">{child.count}</small>
        </button>
        {open && contents(child, depth + 1)}
      </li>;
    })}
    {folder.instruments.map(instrument => <li className={`sound-item ${selected.id === instrument.id ? 'selected' : ''}`} key={instrument.id} style={{ marginLeft: depth * 10 }}>
      <button className="sound-select" aria-label={`${instrument.name} ${instrument.category} · ${noteName(instrument.rootNote)}`} aria-pressed={selected.id === instrument.id}
        title={`${instrument.description ?? instrument.name} · ${noteName(instrument.rootNote)}${instrument.duration ? ` · ${instrument.duration.toFixed(1)} s` : ''} · ${selectionHint}`} onClick={() => onChoose(instrument.id)} onDoubleClick={() => onChoose(instrument.id, true)}>
        <span className="library-sample-label"><strong>{librarySampleName(instrument)}</strong>{instrument.loop && <span className="sustain-badge" title="Holds until the next note or OFF">Sustain</span>}</span>
      </button>
      <button className="sound-preview" aria-label={`Preview ${instrument.name}`} title={`Preview ${instrument.name}`} onClick={() => onChoose(instrument.id, true)}><Play size={12} fill="currentColor"/></button>
    </li>)}
  </ul>;

  return <div className="library-list" ref={container} onKeyDown={event => {
    if (event.code === 'Space') { event.preventDefault(); return; }
    if (['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) event.stopPropagation();
  }}>{contents(tree, 0)}</div>;
}
