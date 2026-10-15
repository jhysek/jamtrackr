import generated from '../../public/samples/generated.json';
import acoustic from '../../public/samples/vcsl.json';
import mood from '../../public/samples/mood.json';
import strings from '../../public/samples/strings.json';
import korg from '../../public/samples/korg.json';
import game from '../../public/samples/game-samples.json';
import type { Instrument, Project } from '../types';

// Retired sounds remain resolvable for saved projects, but are never offered in the library.
const bundled = [...generated, ...acoustic, ...mood, ...strings, ...korg] as Instrument[];
const available = (instrument: Instrument) => instrument.category !== 'Glitch' && instrument.id !== 'fx-glitch';
export const BUNDLED_LIBRARY = bundled.filter(available);
export const GAME_LIBRARY = game as Instrument[];
export const LIBRARY = [...BUNDLED_LIBRARY, ...GAME_LIBRARY];
const byId = new Map([...bundled, ...GAME_LIBRARY].map(instrument => [instrument.id, instrument]));
const foldersById = new Map(game.map(instrument => [instrument.id, instrument.folders]));
export const sampleFoldersFor = (id: string): string[] => foldersById.get(id) ?? [];
export const instrumentsFor = (project: Project) => [...LIBRARY.filter(i => !project.customSamples.some(c => c.id === i.id)), ...project.customSamples].filter(available);
export const instrumentFor = (project: Project, id: string) => project.customSamples.find(i => i.id === id) ?? byId.get(id);
