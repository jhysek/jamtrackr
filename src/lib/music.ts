import { ROWS, type Cell, type Project } from '../types';

export const NOTE_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
export const PIANO_KEYS: Record<string, number> = {
  KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6,
  KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
  KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17,
  Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23,
};
export const KEY_LABELS = ['Z', 'S', 'X', 'D', 'C', 'V', 'G', 'B', 'H', 'N', 'J', 'M', 'Q', '2', 'W', '3', 'E', 'R', '5', 'T', '6', 'Y', '7', 'U'];
export function noteName(note: number) {
  return note === -1 ? 'OFF' : `${NOTE_NAMES[note % 12]}${Math.floor(note / 12) - 1}`;
}
export function inScale(note: number, root: number, mode: 'major' | 'minor') {
  return (mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]).includes((note - root + 120) % 12);
}
export const rowSeconds = (bpm: number) => 60 / bpm / 4;
export function quantizeRow(elapsed: number, bpm: number) {
  return ((Math.round(elapsed / rowSeconds(bpm)) % ROWS) + ROWS) % ROWS;
}
export function audibleTracks(project: Project) {
  const tracks = project.tracks.slice(0, project.trackCount);
  const hasSolo = tracks.some(t => t.solo);
  return tracks.map(t => !t.mute && (!hasSolo || t.solo));
}
export interface NoteEvent { time: number; duration: number; track: number; cell: Cell }
export function timeline(project: Project, ids: string[]) {
  const rows = ids.flatMap(id => project.patterns.find(p => p.id === id)!.rows);
  const seconds = rowSeconds(project.bpm);
  const events: NoteEvent[] = [];
  const audible = audibleTracks(project);
  for (let track = 0; track < project.trackCount; track++) {
    if (!audible[track]) continue;
    let previous: NoteEvent | undefined;
    rows.forEach((row, index) => {
      const cell = row[track];
      if (!cell) return;
      if (previous) previous.duration = index * seconds - previous.time;
      previous = undefined;
      if (cell.note >= 0) {
        previous = { time: index * seconds, duration: rows.length * seconds - index * seconds, track, cell };
        events.push(previous);
      }
    });
  }
  return { events: events.sort((a, b) => a.time - b.time), duration: rows.length * seconds };
}
