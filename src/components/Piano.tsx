import { ChevronLeft, ChevronRight, Music2 } from 'lucide-react';
import { inScale, KEY_LABELS, noteName } from '../lib/music';
import type { Project } from '../types';

export function Piano({ octave, pressed, project, scaleLock, instrumentName, onOctave, onPlay, onRelease }:
  { octave: number; pressed: Set<number>; project: Project; scaleLock: boolean; instrumentName: string; onOctave: (octave: number) => void; onPlay: (note: number) => void; onRelease: (note: number) => void }) {
  const base = (octave + 1) * 12;
  const whites = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23];
  const blacks = [{n:1,x:1},{n:3,x:2},{n:6,x:4},{n:8,x:5},{n:10,x:6},{n:13,x:8},{n:15,x:9},{n:18,x:11},{n:20,x:12},{n:22,x:13}];
  const key = (offset: number, black: boolean, x?: number) => {
    const note = base + offset, allowed = inScale(note, project.scale.root, project.scale.mode);
    return <button key={offset} className={`piano-key ${black ? 'black' : 'white'} ${pressed.has(note) ? 'pressed' : ''} ${allowed ? 'scale-note' : ''} ${scaleLock && !allowed ? 'outside-scale' : ''}`}
      style={black ? { left: `calc(${x! / 14 * 100}% - 2.1%)` } : undefined}
      aria-label={`Play ${noteName(note)}`} disabled={scaleLock && !allowed}
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); onPlay(note); }}
      onPointerUp={() => onRelease(note)} onPointerCancel={() => onRelease(note)}>
      {!black && <span className="piano-note">{noteName(note)}</span>}<span className="piano-key-label">{KEY_LABELS[offset]}</span>
    </button>;
  };
  return <div className="piano-panel"><div className="piano-info"><span className="eyebrow">SELECTED SOUND</span><strong><Music2 size={15}/>{instrumentName}</strong><div className="octave-control"><button className="icon-button" aria-label="Lower octave" disabled={octave<=1} onClick={() => onOctave(octave-1)}><ChevronLeft size={15}/></button><span>Octave <b>{octave}</b></span><button className="icon-button" aria-label="Higher octave" disabled={octave>=7} onClick={() => onOctave(octave+1)}><ChevronRight size={15}/></button></div></div>
    <div className="piano-keys"><div className="white-keys">{whites.map(n => key(n,false))}</div>{blacks.map(({n,x}) => key(n,true,x))}</div>
    <div className="piano-hint"><span className="pulse-dot"/>Your keyboard is the instrument<span className="muted">Z–M · Q–U</span></div>
  </div>;
}
