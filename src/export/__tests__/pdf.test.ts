import { describe, expect, it } from 'vitest';
import { buildPdf } from '../pdf';
import { createProject } from '../../state/project';
import { parsePatternText } from '../../core/patternText';

describe('PDF dello schema', () => {
  it('produce un PDF con tutte le righe (anche su più pagine)', async () => {
    const p = createProject({ kind: 'ring' }, 'it', { project: 'Orsetto è bello', piece: 'Corpo' });
    const long = Array.from({ length: 70 }, (_, i) => `R${i + 7}: 18 sc`).join('\n');
    const lines = parsePatternText(`Part 1\nR1: 6 sc in ring\nR2: inc x6\nR3: (sc, inc) x6\nR4-6: 18 sc\nNote: imbottisci bene\n${long}\nR77: 20 sc`);
    const blob = await buildPdf({ ...p, pieces: [{ ...p.pieces[0], lines }] }, 'it', null, new Date(2026, 11, 17));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const head = new TextDecoder().decode(bytes.slice(0, 5));
    expect(head).toBe('%PDF-');
    const body = new TextDecoder('latin1').decode(bytes);
    expect(body).toContain('/Count 3'); // 3 pagine
  });
});
