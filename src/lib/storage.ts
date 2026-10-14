import type { SavedProject } from '../types';

let database: Promise<IDBDatabase> | undefined;
function openDB() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('trackr-studio', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('projects', { keyPath: 'project.id' });
      request.result.createObjectStore('settings');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
  });
}
export async function saveProject(record: SavedProject) {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['projects', 'settings'], 'readwrite');
    tx.objectStore('projects').put(record);
    tx.objectStore('settings').put(record.project.id, 'lastProject');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Save was interrupted.'));
  });
}
export async function listProjects(): Promise<SavedProject[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction('projects').objectStore('projects').getAll();
    request.onsuccess = () => resolve(request.result.sort((a: SavedProject, b: SavedProject) => b.savedAt - a.savedAt));
    request.onerror = () => reject(request.error);
  });
}
export async function restoreProject(): Promise<SavedProject | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['projects', 'settings']);
    const last = tx.objectStore('settings').get('lastProject');
    last.onsuccess = () => {
      if (!last.result) return resolve(undefined);
      const project = tx.objectStore('projects').get(last.result);
      project.onsuccess = () => resolve(project.result);
      project.onerror = () => reject(project.error);
    };
    last.onerror = () => reject(last.error);
  });
}
