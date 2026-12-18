import { describe, expect, it } from 'vitest';
import { checkForUpdate, cleanNotes, compareVersions, parseVersion, pickUpdate, type GithubRelease } from '../update';

const SHA = 'a'.repeat(64);
const rel = (over: Partial<GithubRelease> = {}): GithubRelease => ({
  tag_name: 'v0.3.0',
  body: '## Novità\n- **Nuovo** aspetto\n- Corretto `un` errore\n\n\n\nGrazie',
  html_url: 'https://github.com/x/y/releases/tag/v0.3.0',
  assets: [{ name: 'Gomitolo-v0.3.0.apk', browser_download_url: 'https://github.com/x/y/releases/download/v0.3.0/Gomitolo-v0.3.0.apk', size: 5000000, digest: `sha256:${SHA}` }],
  ...over,
});

describe('versioni', () => {
  it('legge x.y.z con o senza v', () => {
    expect(parseVersion('v1.2.3')).toEqual([1, 2, 3]);
    expect(parseVersion('0.10.0')).toEqual([0, 10, 0]);
    expect(parseVersion('1.2')).toBeNull();
    expect(parseVersion('nope')).toBeNull();
  });
  it('confronta numericamente (0.10.0 > 0.9.0)', () => {
    expect(compareVersions('0.10.0', '0.9.0')).toBeGreaterThan(0);
    expect(compareVersions('v1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.2.0', '0.2.1')).toBeLessThan(0);
    expect(compareVersions('x', '1.0.0')).toBe(0);
  });
});

describe('scelta dell\'aggiornamento', () => {
  it('release più nuova → informazioni per aggiornare', () => {
    const u = pickUpdate(rel(), '0.2.0')!;
    expect(u.version).toBe('0.3.0');
    expect(u.url).toContain('Gomitolo-v0.3.0.apk');
    expect(u.sha256).toBe(SHA);
    expect(u.size).toBe(5000000);
  });
  it('stessa versione o più vecchia → niente', () => {
    expect(pickUpdate(rel(), '0.3.0')).toBeNull();
    expect(pickUpdate(rel(), '1.0.0')).toBeNull();
  });
  it('bozze, anteprime, tag strani, release senza APK → niente', () => {
    expect(pickUpdate(rel({ draft: true }), '0.1.0')).toBeNull();
    expect(pickUpdate(rel({ prerelease: true }), '0.1.0')).toBeNull();
    expect(pickUpdate(rel({ tag_name: 'nightly' }), '0.1.0')).toBeNull();
    expect(pickUpdate(rel({ assets: [{ name: 'note.txt', browser_download_url: 'https://x/note.txt' }] }), '0.1.0')).toBeNull();
  });
  it('senza digest l\'impronta manca (resta il controllo di Android sulla firma)', () => {
    const r = rel(); r.assets![0].digest = null;
    expect(pickUpdate(r, '0.1.0')!.sha256).toBeNull();
  });
  it('pulisce le note', () => {
    expect(cleanNotes('## Novità\n- **Nuovo** aspetto\n- Corretto `un` errore\n\n\n\nGrazie')).toBe('Novità\n• Nuovo aspetto\n• Corretto un errore\n\nGrazie');
    expect(cleanNotes(null)).toBe('');
    expect(cleanNotes('- Uno\n- Due\n\n---\nSHA-256: abc')).toBe('• Uno\n• Due');
  });
});

describe('controllo online', () => {
  const resp = (status: number, body?: unknown) => (() => Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status }))) as unknown as typeof fetch;
  it('trova la release nuova', async () => {
    expect((await checkForUpdate('0.2.0', resp(200, rel())))?.version).toBe('0.3.0');
  });
  it('nessuna release (404) o già aggiornati → null', async () => {
    expect(await checkForUpdate('0.2.0', resp(404))).toBeNull();
    expect(await checkForUpdate('0.3.0', resp(200, rel()))).toBeNull();
  });
  it('errore del server → eccezione', async () => {
    await expect(checkForUpdate('0.2.0', resp(500))).rejects.toThrow();
  });
});
