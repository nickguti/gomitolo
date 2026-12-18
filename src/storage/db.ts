// Archivio locale dei progetti (IndexedDB): funziona offline, senza account né server.

import { newId } from '../core/ids';
import type { Project } from '../core/types';

const DB_NAME = 'gomitolo';
const DB_VERSION = 1;

export interface ProjectSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  pieceCount: number;
  roundCount: number;
  thumb?: string; // anteprima PNG (data URL)
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('thumbs')) db.createObjectStore('thumbs', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

/** Solo per i test: chiude e dimentica la connessione. */
export async function resetDbConnection() {
  if (dbPromise) (await dbPromise).close();
  dbPromise = null;
}

function tx<T>(stores: string[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then((db) => new Promise<T | undefined>((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result: T | undefined;
    const req = fn(t);
    if (req) req.onsuccess = () => { result = req.result; };
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export async function saveProject(p: Project): Promise<void> {
  await tx(['projects'], 'readwrite', (t) => t.objectStore('projects').put(p));
}

export async function loadProject(id: string): Promise<Project | null> {
  return (await tx<Project>(['projects'], 'readonly', (t) => t.objectStore('projects').get(id))) ?? null;
}

export async function deleteProject(id: string): Promise<void> {
  await tx(['projects', 'thumbs'], 'readwrite', (t) => {
    t.objectStore('projects').delete(id);
    t.objectStore('thumbs').delete(id);
  });
}

export async function saveThumb(id: string, dataUrl: string): Promise<void> {
  await tx(['thumbs'], 'readwrite', (t) => t.objectStore('thumbs').put({ id, dataUrl }));
}

/** Elenco dei progetti, dal più recente. */
export async function listProjects(): Promise<ProjectSummary[]> {
  const projects = (await tx<Project[]>(['projects'], 'readonly', (t) => t.objectStore('projects').getAll())) ?? [];
  const thumbs = (await tx<{ id: string; dataUrl: string }[]>(['thumbs'], 'readonly', (t) => t.objectStore('thumbs').getAll())) ?? [];
  const thumbOf = new Map(thumbs.map((x) => [x.id, x.dataUrl]));
  return projects
    .map((p) => ({
      id: p.id,
      name: p.name,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      pieceCount: p.pieces.length,
      roundCount: p.pieces.reduce((a, pc) => a + pc.lines.reduce((b, l) => b + (l.type === 'round' && (l.raw.trim() || l.ir?.length) ? l.span : 0), 0), 0),
      thumb: thumbOf.get(p.id),
    }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

/** Copia di un progetto con un nuovo id e il nome "… (copia)". */
export async function duplicateProject(id: string, copySuffix: string): Promise<Project | null> {
  const p = await loadProject(id);
  if (!p) return null;
  const now = Date.now();
  const copy: Project = { ...structuredClone(p), id: newId(), name: `${p.name} ${copySuffix}`, createdAt: now, updatedAt: now };
  await saveProject(copy);
  const thumbs = (await tx<{ id: string; dataUrl: string }>(['thumbs'], 'readonly', (t) => t.objectStore('thumbs').get(id)));
  if (thumbs) await saveThumb(copy.id, thumbs.dataUrl);
  return copy;
}
