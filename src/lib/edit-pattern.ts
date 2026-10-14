import type { Cell, Cursor, Project } from '../types';

export type InstrumentScope = 'one' | 'all' | 'same';

// Mutate a project draft so the default sound and existing notes share one Undo step.
export function setPatternInstrument(project: Project, patternId: string, cursor: Cursor, instrument: string, scope: InstrumentScope) {
  const pattern = project.patterns.find(p => p.id === patternId)!;
  project.tracks[cursor.track].instrument = instrument;
  const selected = pattern.rows[cursor.row][cursor.track];
  const match = selected && selected.note >= 0 ? selected.instrument : undefined;
  const rows = scope === 'one' ? [pattern.rows[cursor.row]] : pattern.rows;
  for (const row of rows) {
    const cell = row[cursor.track];
    if (!cell || cell.note < 0) continue;
    if (scope === 'same' && cell.instrument !== match) continue;
    cell.instrument = instrument;
  }
}

export function fillPatternColumn(project: Project, patternId: string, track: number, rows: (Cell | null)[], instrument: string) {
  const pattern = project.patterns.find(p => p.id === patternId)!;
  project.tracks[track].instrument = instrument;
  for (let row = 0; row < pattern.rows.length; row++) {
    const cell = rows[row];
    pattern.rows[row][track] = cell ? { ...cell } : null;
  }
}

export function shiftPatternColumn(project: Project, patternId: string, track: number, direction: -1 | 1) {
  const pattern = project.patterns.find(p => p.id === patternId)!;
  const cells = pattern.rows.flatMap(row => {
    const cell = row[track];
    return cell && cell.note >= 0 ? [cell] : [];
  });
  const delta = direction * 12;
  if (!cells.length || cells.some(cell => cell.note + delta < 0 || cell.note + delta > 119)) return 0;
  for (const cell of cells) cell.note += delta;
  return cells.length;
}

export function repeatPatternCell(project: Project, patternId: string, cursor: Cursor, every: 2 | 4 | 8) {
  const pattern = project.patterns.find(p => p.id === patternId)!;
  const cell = pattern.rows[cursor.row][cursor.track];
  if (!cell) return 0;
  for (let row = cursor.row + 1; row < pattern.rows.length; row++) {
    const existing = pattern.rows[row][cursor.track];
    if (existing?.note === cell.note && existing.instrument === cell.instrument && existing.volume === cell.volume) pattern.rows[row][cursor.track] = null;
  }
  let copies = 0;
  for (let row = cursor.row + every; row < pattern.rows.length; row += every) {
    pattern.rows[row][cursor.track] = { ...cell };
    copies++;
  }
  return copies;
}
