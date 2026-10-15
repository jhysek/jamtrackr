import { instrumentFor } from '../data/instruments';
import { audibleTracks } from './music';
import type { Project } from '../types';

export type SequenceEvent = { row: number; track: number } & (
  { op: 'note_on'; sample: string; note: number; volume: number } | { op: 'note_off' }
);
export interface SequenceSample {
  id: string; name: string; file: string; root_note: number; gain: number;
  attack: number; release: number; loop?: { start: number; end: number };
  source: string; license: string;
}
export interface GodotSequence {
  format: 'trackr-sequence'; version: 1; title: string; bpm: number; rows_per_beat: 4; loop: boolean;
  master_gain: number;
  tracks: { name: string; volume: number; pan: number }[];
  samples: SequenceSample[];
  patterns: { id: string; name: string; row_count: number; events: SequenceEvent[] }[];
  order: string[];
}

/** Preserve musical time and explicit OFFs; mute/solo are baked into the export. */
export function godotSequence(project: Project, ids: string[], loop: boolean): GodotSequence {
  if (!ids.length) throw new Error('Choose at least one pattern to export.');
  const audible = audibleTracks(project);
  const used = new Set<string>();
  const patterns = [...new Set(ids)].map(id => {
    const pattern = project.patterns.find(p => p.id === id);
    if (!pattern) throw new Error(`Missing pattern ${id}.`);
    const events: SequenceEvent[] = [];
    pattern.rows.forEach((row, index) => row.slice(0, project.trackCount).forEach((cell, track) => {
      if (!cell || !audible[track]) return;
      if (cell.note < 0) events.push({ row: index, track, op: 'note_off' });
      else {
        used.add(cell.instrument);
        events.push({ row: index, track, op: 'note_on', sample: cell.instrument, note: cell.note, volume: cell.volume });
      }
    }));
    return { id, name: pattern.name, row_count: pattern.rows.length, events };
  });
  const samples = [...used].map((id, index): SequenceSample => {
    const instrument = instrumentFor(project, id);
    if (!instrument) throw new Error(`Missing sample ${id}.`);
    return { id, name: instrument.name, file: `samples/${String(index).padStart(4, '0')}.wav`,
      root_note: instrument.rootNote, gain: instrument.gain,
      attack: instrument.attack ?? .003, release: instrument.release ?? .012,
      ...(instrument.loop ? { loop: { ...instrument.loop } } : {}),
      source: instrument.source, license: instrument.license };
  });
  return { format: 'trackr-sequence', version: 1, title: project.title, bpm: project.bpm, rows_per_beat: 4,
    loop, master_gain: .65, tracks: project.tracks.slice(0, project.trackCount).map((track, i) => ({
      name: track.name, volume: audible[i] ? track.volume : 0, pan: track.pan,
    })), samples, patterns, order: [...ids] };
}
