import type { Instrument } from '../types';

export const DEFAULT_VSCO_BASE_URL = 'https://storage.googleapis.com/jamtrackr-samples/vsco/v1/';

export function cloudInstruments(catalog: (Omit<Instrument, 'url'> & { path: string; pitchSource: string })[], baseURL: string): Instrument[] {
  const base = baseURL.replace(/\/+$/, '') + '/';
  return catalog.map(({ path, pitchSource: _pitchSource, ...instrument }) => ({
    ...instrument, url: base + path.split('/').map(encodeURIComponent).join('/'),
  }));
}
