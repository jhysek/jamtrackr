import generated from '../../public/samples/generated.json';
import acoustic from '../../public/samples/vcsl.json';
import mood from '../../public/samples/mood.json';
import strings from '../../public/samples/strings.json';
import korg from '../../public/samples/korg.json';
import vsco from './vsco.json';
import { cloudInstruments, DEFAULT_VSCO_BASE_URL } from '../lib/sample-library';
import type { Instrument, Project } from '../types';

// Retired sounds remain resolvable for saved projects, but are never offered in the library.
const bundled = [...generated, ...acoustic, ...mood, ...strings, ...korg] as Instrument[];
const available = (instrument: Instrument) => instrument.category !== 'Glitch' && instrument.id !== 'fx-glitch';
export const BUNDLED_LIBRARY = bundled.filter(available);
export const VSCO_LIBRARY = cloudInstruments(vsco as Parameters<typeof cloudInstruments>[0], import.meta.env.VITE_VSCO_BASE_URL?.trim() || DEFAULT_VSCO_BASE_URL);
export const LIBRARY = [...BUNDLED_LIBRARY, ...VSCO_LIBRARY];
const byId = new Map([...bundled, ...VSCO_LIBRARY].map(instrument => [instrument.id, instrument]));
const foldersById = new Map(vsco.map(instrument => {
  const directories = instrument.path.split('/').slice(0, -1);
  const [family, ...folders] = directories;
  return [instrument.id, family === 'VSCO 1 Percussion' ? ['Legacy percussion', ...folders] : folders.length ? folders : [family]] as const;
}));
export const sampleFoldersFor = (id: string): string[] => foldersById.get(id) ?? [];
export const instrumentsFor = (project: Project) => [...LIBRARY.filter(i => !project.customSamples.some(c => c.id === i.id)), ...project.customSamples].filter(available);
export const instrumentFor = (project: Project, id: string) => project.customSamples.find(i => i.id === id) ?? byId.get(id);
