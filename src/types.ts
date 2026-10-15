export const ROWS = 64;
export const MAX_TRACKS = 16;
// Glitch is retained only for compatibility with older project files.
export type Category = 'Drums' | 'Bass' | 'Synthwave' | 'Chiptune' | 'Cyberpunk' | 'Glitch' | 'Strings' | 'Atmosphere' | 'Keys' | 'Guitar' | 'Acoustic' | 'FX' | 'Custom';
export interface Instrument {
  id: string; name: string; category: Category; url: string; rootNote: number;
  gain: number; loop?: { start: number; end: number }; source: string; license: string;
  attack?: number; release?: number; duration?: number; description?: string; tags?: string[];
}
export interface Cell { note: number; instrument: string; volume: number }
export interface Track {
  name: string; instrument: string; volume: number; pan: number; mute: boolean; solo: boolean;
}
export interface Pattern { id: string; name: string; rows: (Cell | null)[][] }
export interface Project {
  version: 1; id: string; title: string; bpm: number; trackCount: number;
  scale: { root: number; mode: 'major' | 'minor' };
  tracks: Track[]; patterns: Pattern[]; order: string[]; customSamples: Instrument[];
}
export interface Cursor { row: number; track: number; field: number }
export interface Editor {
  patternId: string; cursor: Cursor; octave: number; step: number;
  instrument: string; scaleLock: boolean; editMode: boolean; metronome: boolean;
}
export interface SavedProject { project: Project; editor: Editor; savedAt: number }
