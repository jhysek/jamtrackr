import { memo, useEffect, useRef } from 'react';
import { Repeat2, Rows3, Square, Volume2 } from 'lucide-react';
import { noteName } from '../lib/music';
import { instrumentFor } from '../data/instruments';
import type { Cursor, Pattern, Project } from '../types';

export const TRACK_COLORS = ['#dbb781', '#82d5bd', '#e3bd7c', '#7eaade', '#f39aac', '#b4c780', '#dda5e9', '#8ad0d8'];
export function bounds(start: Cursor, end?: Cursor) {
  return { top: Math.min(start.row, end?.row ?? start.row), bottom: Math.max(start.row, end?.row ?? start.row),
    left: Math.min(start.track, end?.track ?? start.track), right: Math.max(start.track, end?.track ?? start.track) };
}
export const PatternGrid = memo(function PatternGrid({ project, pattern, cursor, selection, playRow, editMode, editingDisabled, wholeTrackInstruments, onCursor, onTrack, onFocus, onRename, onInstrumentScope, onRepeat }:
  { project: Project; pattern: Pattern; cursor: Cursor; selection?: Cursor; playRow: number;
    editMode: boolean; editingDisabled: boolean; wholeTrackInstruments: Set<number>; onCursor: (cursor: Cursor, extend: boolean) => void;
    onTrack: (track: number, key: 'mute' | 'solo') => void; onFocus: () => void; onRename: (track: number, name: string) => void;
    onInstrumentScope: (track: number) => void; onRepeat: (every: 2 | 4 | 8) => void }) {
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => { grid.current?.querySelector(`[data-row="${cursor.row}"] [data-track="${cursor.track}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [cursor.row, cursor.track]);
  useEffect(() => { if (playRow >= 0) grid.current?.querySelector(`[data-row="${playRow}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [playRow]);
  const selected = bounds(cursor, selection);
  return <div className="pattern-grid" ref={grid} tabIndex={0} onFocus={onFocus} role="grid" aria-label="Tracker: 64 rows" aria-rowcount={64} aria-colcount={project.trackCount}>
    <div className="grid-content" style={{ minWidth: project.trackCount * 164 + 48 }}>
      <div className="track-headers"><div className="row-header"><span>ROW</span></div>{project.tracks.slice(0, project.trackCount).map((track, i) => {
        const sounds = [...new Set(pattern.rows.flatMap(row => { const cell = row[i]; return cell && cell.note >= 0 ? [cell.instrument] : []; }))];
        const wholeTrack = wholeTrackInstruments.has(i);
        return <div className={`track-header ${cursor.track === i ? 'active' : ''}`} key={i} style={{ '--track-color': TRACK_COLORS[i % 8] } as React.CSSProperties}>
          <div className="track-title"><span className="track-number">{String(i + 1).padStart(2, '0')}</span><input value={track.name} maxLength={30} aria-label={`Track name ${i+1}`} onChange={e => onRename(i, e.target.value || `Track ${i+1}`)} /><button className={`mini-button ${track.mute ? 'enabled' : ''}`} onClick={() => onTrack(i, 'mute')} aria-label={`Mute track ${i+1}`} aria-pressed={track.mute}>M</button><button className={`mini-button ${track.solo ? 'enabled' : ''}`} onClick={() => onTrack(i, 'solo')} aria-label={`Solo track ${i+1}`} aria-pressed={track.solo}>S</button></div>
          <div className="track-subtitle"><Volume2 size={12}/><span className="track-sound-name" title={sounds.length > 1 ? 'This track uses multiple sounds' : instrumentFor(project, sounds[0] ?? track.instrument)?.name}>{sounds.length > 1 ? 'Mixed sounds' : instrumentFor(project, sounds[0] ?? track.instrument)?.name}</span><button className={`instrument-scope-button ${wholeTrack ? 'enabled' : ''}`} aria-label={`Change sound for all notes in track ${i+1}`} aria-pressed={wholeTrack} title={wholeTrack ? 'All notes: library choices change this entire column in the current pattern. Click for one-note mode.' : 'One note: library choices change the selected note. Click to apply the selected library sound to this entire column.'} disabled={editingDisabled} onClick={() => onInstrumentScope(i)} onKeyDown={e => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); }}>{wholeTrack ? <Rows3 size={13}/> : <Square size={13}/>}<span>{wholeTrack ? 'All' : 'One'}</span></button></div>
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
            <span className={`instrument-field ${active && cursor.field === 1 ? 'field-active' : ''}`} title={instrument?.name} onPointerDown={e => { e.stopPropagation(); onCursor({ row: index, track, field: 1 }, e.shiftKey); grid.current?.focus({ preventScroll: true }); }}>{cell && cell.note >= 0 ? (instrument?.name.split(' ')[0].slice(0, 7) ?? '?') : '···'}</span>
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
  </div>;
});
