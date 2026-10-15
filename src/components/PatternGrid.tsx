import { memo, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Library, Repeat2, Rows3, Square, SquareStack, Volume2 } from 'lucide-react';
import { noteName } from '../lib/music';
import { CHORD_PROGRESSIONS, COLUMN_FILLS, progressionLabel, type FillGroup } from '../data/column-fills';
import { instrumentFor } from '../data/instruments';
import { librarySampleName } from '../lib/library-tree';
import { ROWS, type Cursor, type Pattern, type Project } from '../types';
import type { InstrumentScope } from '../lib/edit-pattern';

export const TRACK_COLORS = ['#dbb781', '#82d5bd', '#e3bd7c', '#7eaade', '#f39aac', '#b4c780', '#dda5e9', '#8ad0d8'];
export function bounds(start: Cursor, end?: Cursor) {
  if (end && end.row < 0) return { top: 0, bottom: ROWS - 1, left: end.track, right: end.track }; // Ctrl/Cmd+A: every row in that track
  return { top: Math.min(start.row, end?.row ?? start.row), bottom: Math.max(start.row, end?.row ?? start.row),
    left: Math.min(start.track, end?.track ?? start.track), right: Math.max(start.track, end?.track ?? start.track) };
}
const FILL_GROUPS: FillGroup[] = ['Drums', 'Bass', 'Melody', 'Atmosphere'];
export const PatternGrid = memo(function PatternGrid({ project, pattern, cursor, selection, playRow, editMode, editingDisabled, instrumentScopes, onCursor, onTrack, onFocus, onRename, onInstrumentScope, onRepeat, onFill }:
  { project: Project; pattern: Pattern; cursor: Cursor; selection?: Cursor; playRow: number;
    editMode: boolean; editingDisabled: boolean; instrumentScopes: Record<number, InstrumentScope>; onCursor: (cursor: Cursor, extend: boolean) => void;
    onTrack: (track: number, key: 'mute' | 'solo') => void; onFocus: () => void; onRename: (track: number, name: string) => void;
    onInstrumentScope: (track: number) => void; onRepeat: (every: 2 | 4 | 8) => void; onFill: (track: number, id: string, progression: string) => void }) {
  const grid = useRef<HTMLDivElement>(null);
  const [progression, setProgression] = useState('pop');
  const [fillMenu, setFillMenu] = useState<{ track: number; top?: number; bottom?: number; left: number; maxHeight: number; width: number } | null>(null);
  useEffect(() => { grid.current?.querySelector(`[data-row="${cursor.row}"] [data-track="${cursor.track}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [cursor.row, cursor.track]);
  useEffect(() => {
    if (!fillMenu) return;
    const close = () => setFillMenu(null);
    const pointer = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('.column-fill-menu') || target.closest('.column-fill-button')) return;
      close();
    };
    const key = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      close();
    };
    const scroller = grid.current;
    scroller?.addEventListener('scroll', close);
    window.addEventListener('pointerdown', pointer);
    window.addEventListener('keydown', key, true);
    return () => {
      scroller?.removeEventListener('scroll', close);
      window.removeEventListener('pointerdown', pointer);
      window.removeEventListener('keydown', key, true);
    };
  }, [fillMenu]);
  useEffect(() => { if (playRow >= 0) grid.current?.querySelector(`[data-row="${playRow}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [playRow]);
  const selected = bounds(cursor, selection);
  return <div className="pattern-grid" ref={grid} tabIndex={0} onFocus={onFocus} role="grid" aria-label="Tracker: 64 rows" aria-rowcount={64} aria-colcount={project.trackCount}>
    <div className="grid-content" style={{ minWidth: project.trackCount * 164 + 48 }}>
      <div className="track-headers"><div className="row-header"><span>ROW</span></div>{project.tracks.slice(0, project.trackCount).map((track, i) => {
        const sounds = [...new Set(pattern.rows.flatMap(row => { const cell = row[i]; return cell && cell.note >= 0 ? [cell.instrument] : []; }))];
        const sound = instrumentFor(project, sounds[0] ?? track.instrument);
        const scope = instrumentScopes[i] ?? 'same';
        const scopeLabel = scope === 'all' ? 'All' : scope === 'same' ? 'Same' : 'One';
        const scopeTitle = scope === 'same'
          ? 'Same sound: library choices change every note in this column that uses the same sound as the selected row. Click to change the entire column.'
          : scope === 'all'
            ? 'All notes: library choices change this entire column in the current pattern. Click for one-note mode.'
            : 'One note: library choices change the selected note. Click to change notes that use the same sound as the selected row.';
        return <div className={`track-header ${cursor.track === i ? 'active' : ''}`} key={i} style={{ '--track-color': TRACK_COLORS[i % 8] } as React.CSSProperties}>
          <div className="track-title"><span className="track-number">{String(i + 1).padStart(2, '0')}</span><input value={track.name} maxLength={30} aria-label={`Track name ${i+1}`} onChange={e => onRename(i, e.target.value || `Track ${i+1}`)} /><button className={`mini-button ${track.mute ? 'enabled' : ''}`} onClick={() => onTrack(i, 'mute')} aria-label={`Mute track ${i+1}`} aria-pressed={track.mute}>M</button><button className={`mini-button ${track.solo ? 'enabled' : ''}`} onClick={() => onTrack(i, 'solo')} aria-label={`Solo track ${i+1}`} aria-pressed={track.solo}>S</button></div>
          <div className="track-subtitle"><Volume2 size={12}/><span className="track-sound-name" title={sounds.length > 1 ? 'This track uses multiple sounds' : sound?.name}>{sounds.length > 1 ? 'Mixed sounds' : sound ? librarySampleName(sound) : '?'}</span><button type="button" className="column-fill-button" aria-label={`Fill track ${i + 1}`} aria-haspopup="menu" aria-expanded={fillMenu?.track === i} title="Drop a drum, bass, melody, or atmosphere loop into this column" disabled={editingDisabled} onClick={event => { if (fillMenu?.track === i) { setFillMenu(null); return; } const rect = event.currentTarget.getBoundingClientRect(); const width = 248; const limit = document.querySelector('.piano-panel')?.getBoundingClientRect().top ?? window.innerHeight; const below = limit - rect.bottom - 4; const above = rect.top - 8; const upward = below < 180 && above > below; setFillMenu({ track: i, width, left: Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)), top: upward ? undefined : rect.bottom + 4, bottom: upward ? window.innerHeight - rect.top + 4 : undefined, maxHeight: Math.max(120, (upward ? above : below) - 8) }); }} onKeyDown={event => { if (event.code === 'Space' || event.code === 'Enter') event.stopPropagation(); }}><Library size={13}/></button><button className={`instrument-scope-button ${scope === 'same' ? '' : 'enabled'}`} aria-label={scope === 'all' ? `Change sound for all notes in track ${i+1}` : scope === 'same' ? `Change matching sounds in track ${i+1}` : `Change sound for one note in track ${i+1}`} aria-pressed={scope !== 'same'} title={scopeTitle} disabled={editingDisabled} onClick={() => onInstrumentScope(i)} onKeyDown={e => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); }}>{scope === 'all' ? <Rows3 size={13}/> : scope === 'same' ? <SquareStack size={13}/> : <Square size={13}/>}<span>{scopeLabel}</span></button></div>
          <div className="column-labels"><span>NOTE</span><span>SOUND</span><span>VOL</span></div>
        </div>;
      })}</div>
      {pattern.rows.map((row, index) => <div className={`grid-row ${index % 16 === 0 ? 'bar-row' : index % 4 === 0 ? 'beat-row' : ''} ${playRow === index ? 'playing-row' : ''}`} data-row={index} role="row" key={index}>
        <div className="row-number" role="rowheader">{playRow === index && <span className="play-arrow">▸</span>}{String(index).padStart(2, '0')}</div>
        {row.slice(0, project.trackCount).map((cell, track) => {
          const active = cursor.row === index && cursor.track === track;
          const showRepeat = active && cell && index < pattern.rows.length - 1;
          const inSelection = index >= selected.top && index <= selected.bottom && track >= selected.left && track <= selected.right;
          const instrument = cell && instrumentFor(project, cell.instrument);
          return <div role="gridcell" aria-selected={inSelection} data-track={track} key={track}
            className={`tracker-cell ${active ? 'cursor-cell' : ''} ${inSelection && selection ? 'range-selected' : ''} ${active && editMode ? 'editing-cell' : ''} ${showRepeat ? 'has-repeat-action' : ''}`}
            style={{ '--track-color': TRACK_COLORS[track % 8] } as React.CSSProperties}
            onPointerDown={e => { if (e.button !== 0) return; onCursor({ row: index, track, field: 0 }, e.shiftKey); grid.current?.focus({ preventScroll: true }); }}>
            <span className={`note-field ${cell ? cell.note === -1 ? 'off-note' : 'has-note' : ''} ${active && cursor.field === 0 ? 'field-active' : ''}`} onPointerDown={e => { e.stopPropagation(); onCursor({ row: index, track, field: 0 }, e.shiftKey); grid.current?.focus({ preventScroll: true }); }}>{cell ? noteName(cell.note) : '···'}</span>
            <span className={`instrument-field ${active && cursor.field === 1 ? 'field-active' : ''}`} title={instrument?.name} onPointerDown={e => { e.stopPropagation(); onCursor({ row: index, track, field: 1 }, e.shiftKey); grid.current?.focus({ preventScroll: true }); }}>{cell && cell.note >= 0 ? (instrument ? librarySampleName(instrument) : '?') : '···'}</span>
            <span className={`volume-field ${active && cursor.field === 2 ? 'field-active' : ''}`} onPointerDown={e => { e.stopPropagation(); onCursor({ row: index, track, field: 2 }, e.shiftKey); grid.current?.focus({ preventScroll: true }); }}>{cell && cell.note >= 0 ? String(cell.volume).padStart(2, '0') : '··'}</span>
            {showRepeat && <div className={`row-repeat-menu ${editingDisabled ? 'disabled' : ''}`} onPointerDown={e => e.stopPropagation()}>
              <Repeat2 size={13}/><select aria-label="Repeat selected note" title="Repeat this note down the track. Removes matching pitch, sample and volume below first, then fills the new interval. Undo restores the edit." defaultValue="" disabled={editingDisabled} onChange={event => { const every = Number(event.currentTarget.value) as 2 | 4 | 8; event.currentTarget.value = ''; onRepeat(every); }}>
                <option value="" disabled>Repeat note…</option>{([2,4,8] as const).map(every => <option key={every} value={every}>Every {every} rows</option>)}
              </select>
            </div>}
          </div>;
        })}
      </div>)}
    </div>
    {fillMenu && createPortal(<div className="column-fill-menu" role="menu" aria-label={`Fill track ${fillMenu.track + 1}`} style={{ top: fillMenu.top, bottom: fillMenu.bottom, left: fillMenu.left, width: fillMenu.width, maxHeight: fillMenu.maxHeight }} onPointerDown={event => event.stopPropagation()} onKeyDown={event => { if (event.code === 'Space' || event.code === 'Enter') event.stopPropagation(); }}>
      {FILL_GROUPS.map(group => <div key={group}><p>{group}</p>{group !== 'Drums' && <label className="column-fill-progression"><select aria-label={`${group} chord progression`} value={progression} onChange={event => setProgression(event.target.value)} onKeyDown={event => event.stopPropagation()}>{CHORD_PROGRESSIONS.map(item => <option key={item.id} value={item.id}>{progressionLabel(item, project.scale.mode)}</option>)}</select></label>}<div className="column-fill-options">{COLUMN_FILLS.filter(fill => fill.group === group).map(fill => <button type="button" role="menuitem" key={fill.id} onClick={() => { onFill(fillMenu.track, fill.id, progression); setFillMenu(null); }}>{fill.name}</button>)}</div></div>)}
    </div>, document.body)}
  </div>;
});
