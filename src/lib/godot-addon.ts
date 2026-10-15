import readme from '../../godot/README.md?raw';
import format from '../../godot/FORMAT.md?raw';
import { zip } from './zip';

const files = import.meta.glob<string>('../../godot/addons/trackr/*.{gd,tscn,uid}', {
  query: '?raw', import: 'default', eager: true,
});

/** Bundle the current addon sources in both development and production. */
export function godotAddon(): Promise<Blob> {
  const encoder = new TextEncoder();
  return zip([
    ...Object.entries(files).map(([path, source]) => ({
      name: `addons/trackr/${path.split('/').pop()!}`, data: encoder.encode(source),
    })),
    { name: 'README.md', data: encoder.encode(readme) },
    { name: 'FORMAT.md', data: encoder.encode(format) },
  ]);
}
