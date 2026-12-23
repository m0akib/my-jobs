import type { Application } from './applications.ts';

export const KINDS = { circular: 'Circular', copy: 'Applicant copy', admit: 'Admit card' } as const;
export type Kind = keyof typeof KINDS;
export interface Saved { key: string; app: string; kind: Kind; blob: Blob; savedAt: string }
export const MAX_MB = 25;

export const keyOf = (app: string, kind: Kind) => `${app}::${kind}`;
export const siteOf = (app: Application) => {
  const host = app.url ? new URL(app.url).hostname : app.id.split('|')[0];
  return host.includes('.') ? host : '';
};
/** "NDR - Assistant Director - Applicant copy - AB12CD34.pdf" */
export function fileName(app: Application, kind: Kind): string {
  const short = app.organization.match(/\(([^()]+)\)\s*$/)?.[1] || siteOf(app).split('.')[0].toUpperCase() || app.organization;
  const parts = [short, app.post, KINDS[kind], kind === 'circular' ? '' : app.userId];
  const clean = parts.map((p) => p.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/[. ]+$/, ''));
  return `${clean.filter((p, i) => p && clean.indexOf(p) === i).join(' - ')}.pdf`;
}

/** Returns a real PDF, or null. The type is forced so a page can never be stored and opened as one of ours. */
export async function asPdf(blob: Blob): Promise<Blob | null> {
  if (blob.size > MAX_MB * 1024 * 1024) return null;
  const start = new TextDecoder('latin1').decode(await blob.slice(0, 1024).arrayBuffer());
  return start.includes('%PDF-') ? new Blob([blob], { type: 'application/pdf' }) : null;
}
export const fromDataUrl = (data: string) =>
  new Blob([Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) => c.charCodeAt(0))]);

let database: Promise<IDBDatabase> | undefined;
async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  database ??= new Promise((done, fail) => {
    const request = indexedDB.open('documents', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'key' });
    request.onsuccess = () => done(request.result);
    request.onerror = () => { database = undefined; fail(request.error); };
  });
  const transaction = (await database).transaction('files', mode);
  const request = work(transaction.objectStore('files'));
  return new Promise((done, fail) => {
    transaction.oncomplete = () => done(request.result);
    transaction.onabort = transaction.onerror = () => fail(transaction.error);
  });
}
export const allDocuments = () => run<Saved[]>('readonly', (s) => s.getAll());
export const documentKeys = async () => (await run('readonly', (s) => s.getAllKeys())).map(String);
export const removeDocument = (key: string) => run('readwrite', (s) => s.delete(key));
export async function saveDocument(app: string, kind: Kind, file: Blob, savedAt = new Date().toISOString()): Promise<boolean> {
  const blob = kind in KINDS && app ? await asPdf(file) : null;
  if (!blob) return false;
  await run('readwrite', (s) => s.put({ key: keyOf(app, kind), app, kind, blob, savedAt } satisfies Saved));
  return true;
}
