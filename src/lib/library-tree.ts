import { sampleFoldersFor } from '../data/instruments';
import type { Category, Instrument } from '../types';

export interface LibraryFolder {
  key: string;
  name: string;
  count: number;
  folders: LibraryFolder[];
  instruments: Instrument[];
}

export function instrumentFolders(instrument: Instrument, category: 'All' | Category): string[] {
  return [...(category === 'All' ? [instrument.category] : []), ...sampleFoldersFor(instrument.id)];
}

export function folderKeys(path: string[]): string[] {
  return path.map((_, index) => JSON.stringify(path.slice(0, index + 1)));
}

export function buildLibraryTree(instruments: Instrument[], category: 'All' | Category): LibraryFolder {
  const root: LibraryFolder = { key: '', name: '', count: 0, folders: [], instruments: [] };
  for (const instrument of instruments) {
    let folder = root;
    const path = instrumentFolders(instrument, category);
    const keys = folderKeys(path);
    folder.count++;
    path.forEach((name, index) => {
      let child = folder.folders.find(item => item.key === keys[index]);
      if (!child) {
        child = { key: keys[index], name, count: 0, folders: [], instruments: [] };
        folder.folders.push(child);
      }
      child.count++;
      folder = child;
    });
    folder.instruments.push(instrument);
  }
  const sort = (folder: LibraryFolder) => {
    folder.folders.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    folder.folders.forEach(sort);
  };
  sort(root);
  return root;
}

export function librarySampleName(instrument: Instrument): string {
  if (!sampleFoldersFor(instrument.id).length) return instrument.name;
  const parts = instrument.name.split(' / ').at(-1)!.split('_');
  const note = parts.findIndex(part => /^[A-G][#b]?-?\d$/.test(part));
  return parts.slice(note < 0 ? 0 : note).join(' ');
}
