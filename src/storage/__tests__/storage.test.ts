import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { evaluatePiece } from '../../core/evaluate';
import { createProject } from '../../state/project';
import { deleteProject, duplicateProject, listProjects, loadProject, resetDbConnection, saveProject, saveThumb } from '../db';
import { exportJson, fileBaseName, importJson } from '../file';
import { parsePatternText } from '../../core/patternText';
import { applyColor, unitKeys } from '../../state/colors';
import type { Project } from '../../core/types';

const names = { project: 'Orsetto', piece: 'Testa' };

function legsProject(): Project {
  const p = createProject({ kind: 'ring' }, 'it', names);
  const lines = parsePatternText(`Part 1
R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4-6: 18 sc
Part 2
R1: 6 sc in ring
R2: inc x6
R3: (sc, inc) x6
R4-6: 18 sc
R7: ch 4, sc around part 1, sc in each ch, sc around part 2, sc in the other side of the ch
R8-10: sc around`);
  return { ...p, pieces: [{ ...p.pieces[0], lines }] };
}

beforeEach(async () => {
  await resetDbConnection();
  indexedDB.deleteDatabase('gomitolo');
});

describe('archivio locale', () => {
  it('salva, elenca, ricarica, duplica, elimina', async () => {
    const a = createProject({ kind: 'ring' }, 'it', { project: 'Primo', piece: 'Pezzo 1' });
    const b = { ...createProject({ kind: 'template', template: 'sphere', size: 'M' }, 'it', { project: 'Secondo', piece: 'Pezzo 1' }), updatedAt: Date.now() + 1000 };
    await saveProject(a);
    await saveProject(b);
    await saveThumb(b.id, 'data:image/png;base64,AAAA');
    let list = await listProjects();
    expect(list.map((x) => x.name)).toEqual(['Secondo', 'Primo']);
    expect(list[0]).toMatchObject({ pieceCount: 1, roundCount: 9, thumb: 'data:image/png;base64,AAAA' });
    expect(await loadProject(a.id)).toEqual(a);
    const copy = await duplicateProject(b.id, '(copia)');
    expect(copy?.name).toBe('Secondo (copia)');
    expect(copy?.id).not.toBe(b.id);
    list = await listProjects();
    expect(list).toHaveLength(3);
    expect(list.find((x) => x.id === copy!.id)?.thumb).toBe('data:image/png;base64,AAAA');
    await deleteProject(b.id);
    list = await listProjects();
    expect(list.map((x) => x.name).sort()).toEqual(['Primo', 'Secondo (copia)']);
    expect(await loadProject(b.id)).toBeNull();
  });
});

describe('file .json', () => {
  it('andata e ritorno: stesso schema, stessi conteggi e colori, nuovo id', () => {
    let p = legsProject();
    const ev = evaluatePiece(p.pieces[0]);
    p = applyColor(p, unitKeys(p.pieces[0], ev, ev.rounds[0].stitchIds[0], 'part'), '#4A7BD0', new Map([[p.pieces[0].id, ev]])).project;
    const r = importJson(exportJson(p));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.project.id).not.toBe(p.id);
    expect(r.project.pieces).toEqual(p.pieces);
    expect(evaluatePiece(r.project.pieces[0]).rounds.map((x) => x.count)).toEqual(evaluatePiece(p.pieces[0]).rounds.map((x) => x.count));
  });

  it('rifiuta file non validi con un motivo chiaro', () => {
    expect(importJson('ciao')).toEqual({ ok: false, error: 'notJson' });
    expect(importJson('{"format":"altro"}')).toEqual({ ok: false, error: 'notGomitolo' });
    expect(importJson('{"format":"gomitolo","version":99,"project":{}}')).toEqual({ ok: false, error: 'newerVersion' });
    expect(importJson('{"format":"gomitolo","version":1,"project":{"pieces":[{"lines":[{"id":"x","type":"boh"}]}]}}')).toEqual({ ok: false, error: 'invalid' });
  });

  it('se lo schema interno è rovinato lo ricava di nuovo dal testo', () => {
    const r = importJson(JSON.stringify({ format: 'gomitolo', version: 1, project: { name: 'X', pieces: [{ id: 'p', name: 'A', lines: [{ id: 'l', type: 'round', span: 1, raw: '6 sc in ring', ir: 'rotto' }] }] } }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(evaluatePiece(r.project.pieces[0]).rounds.map((x) => x.count)).toEqual([6]);
  });

  it('nome di file pulito', () => {
    expect(fileBaseName('Orsetto è bello!')).toBe('Orsetto-e-bello');
    expect(fileBaseName('***')).toBe('gomitolo');
  });
});
