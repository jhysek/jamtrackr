import generated from '../../public/samples/generated.json';
import acoustic from '../../public/samples/vcsl.json';
import mood from '../../public/samples/mood.json';
import strings from '../../public/samples/strings.json';
import korg from '../../public/samples/korg.json';
import type { Instrument, Project } from '../types';

export const LIBRARY = [...generated, ...acoustic, ...mood, ...strings, ...korg] as Instrument[];
export const instrumentsFor = (project: Project) => [...LIBRARY.filter(i => !project.customSamples.some(c => c.id === i.id)), ...project.customSamples];
export const instrumentFor = (project: Project, id: string) => project.customSamples.find(i => i.id === id) ?? LIBRARY.find(i => i.id === id);
