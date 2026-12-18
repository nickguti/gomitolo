// PDF dello schema: titolo, immagine del modello 3D, tutti i pezzi con parti, giri (con il numero di
// punti e i colori), note, cose da controllare, legenda delle abbreviazioni.

import { jsPDF } from 'jspdf';
import { roundBodyText } from '../core/canonical';
import { evaluatePiece } from '../core/evaluate';
import { formatLabel, formatStart, partWord, VOCAB } from '../core/format';
import { problemWithRound } from '../core/messages';
import type { Lang, Project } from '../core/types';
import { UI } from '../i18n/ui';
import { lineColorList } from '../state/colors';

const LEGEND: Record<Lang, [string, string][]> = {
  it: [['mb', 'maglia bassa'], ['mma', 'mezza maglia alta'], ['ma', 'maglia alta'], ['mbss', 'maglia bassissima'], ['cat', 'catenella'], ['aum', 'aumento: 2 mb nello stesso punto'], ['dim', 'diminuzione: 2 mb chiusi insieme']],
  es: [['pb', 'punto bajo'], ['pma', 'punto medio alto'], ['pa', 'punto alto'], ['pd', 'punto deslizado'], ['cad', 'cadeneta'], ['aum', 'aumento: 2 pb en el mismo punto'], ['dism', 'disminución: 2 pb cerrados juntos']],
  en: [['sc', 'single crochet'], ['hdc', 'half double crochet'], ['dc', 'double crochet'], ['slst', 'slip stitch'], ['ch', 'chain'], ['inc', 'increase: 2 sc in the same stitch'], ['dec', 'decrease: 2 sc worked together']],
};

const INK: [number, number, number] = [59, 47, 42];
const SOFT: [number, number, number] = [122, 106, 96];
const SAGE: [number, number, number] = [91, 140, 133];
const ACCENT: [number, number, number] = [200, 85, 61];

/** Il carattere standard del PDF non ha tutti i simboli: si sostituiscono i pochi che usiamo. */
const safe = (s: string) => s.replace(/→/g, '-').replace(/[«»]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...');

function imageSize(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') { resolve({ w: 4, h: 3 }); return; }
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || 4, h: img.naturalHeight || 3 });
    img.onerror = () => resolve({ w: 4, h: 3 });
    img.src = dataUrl;
  });
}

export async function buildPdf(project: Project, lang: Lang, image: string | null, date = new Date()): Promise<Blob> {
  const t = UI[lang];
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, M = 16;
  let y = M;
  const ensure = (h: number) => { if (y + h > H - M - 8) { doc.addPage(); y = M; } };
  const text = (s: string, x: number, yy: number, opts?: Parameters<typeof doc.text>[3]) => doc.text(safe(s), x, yy, opts);

  // intestazione
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  text(project.name, M, y + 7);
  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...SOFT);
  text(`${t.pdfSubtitle} · ${date.toLocaleDateString(lang === 'en' ? 'en-US' : lang)}`, M, y + 3);
  y += 9;

  // immagine del modello
  if (image) {
    const { w, h } = await imageSize(image);
    const maxW = W - 2 * M, maxH = 95;
    const k = Math.min(maxW / w, maxH / h);
    const iw = w * k, ih = h * k;
    doc.setFillColor(246, 240, 232);
    doc.roundedRect(M, y, maxW, ih + 6, 3, 3, 'F');
    doc.addImage(image, image.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG', M + (maxW - iw) / 2, y + 3, iw, ih);
    y += ih + 12;
  }

  const problems: string[] = [];
  for (const piece of project.pieces) {
    const ev = evaluatePiece(piece);
    ensure(16);
    doc.setTextColor(...INK);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    text(piece.name, M, y + 6);
    y += 10;
    doc.setDrawColor(231, 220, 207);
    doc.line(M, y, W - M, y);
    y += 4;
    let partNo = 0;
    for (const l of piece.lines) {
      if (l.type === 'part') {
        partNo++;
        ensure(10);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(...SAGE);
        text(`${l.name ?? `${partWord(lang)} ${partNo}`} · ${formatStart(l.start, lang)}`, M, y + 5);
        y += 8;
        continue;
      }
      if (l.type === 'note') {
        const s = l.mark ? VOCAB[lang][l.mark] : l.text;
        if (!s.trim()) continue;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(10);
        doc.setTextColor(...SOFT);
        const wrapped = doc.splitTextToSize(safe(s), W - 2 * M - 22);
        ensure(wrapped.length * 4.6 + 2);
        doc.text(wrapped, M + 22, y + 4.5);
        y += wrapped.length * 4.6 + 2;
        continue;
      }
      if (!l.raw.trim() && (!l.ir || !l.ir.length)) continue; // giro vuoto
      const info = ev.lines[l.id];
      const label = info ? formatLabel(info.from, info.to, lang) : '';
      const counts = (info?.counts ?? []).filter((c): c is number => c !== null);
      const first = counts[0], last = counts[counts.length - 1];
      const count = counts.length === 0 ? '?' : first !== last ? `${first}-${last}` : String(last);
      const colors = lineColorList(l).slice(0, 6);
      const textX = M + 22 + (colors.length ? colors.length * 4 + 1 : 0);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      const wrapped = doc.splitTextToSize(safe(roundBodyText(l, lang)), W - M - 18 - textX);
      const rowH = Math.max(1, wrapped.length) * 5 + 1.5;
      ensure(rowH);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...SOFT);
      text(label, M, y + 4.5);
      colors.forEach((c, i) => {
        const n = parseInt(c.slice(1), 16);
        doc.setFillColor((n >> 16) & 255, (n >> 8) & 255, n & 255);
        doc.setDrawColor(200, 190, 180);
        doc.roundedRect(M + 22 + i * 4, y + 1.2, 3, 3.6, 0.6, 0.6, 'FD');
      });
      const bad = ev.problems.filter((p) => p.lineId === l.id);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...INK);
      doc.text(wrapped, textX, y + 4.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...(bad.length ? ACCENT : INK));
      text(count, W - M, y + 4.5, { align: 'right' });
      y += rowH;
      for (const p of bad) problems.push(`${piece.name} · ${problemWithRound(p, lang)}`);
    }
    y += 4;
  }

  // da controllare
  if (problems.length) {
    ensure(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...ACCENT);
    text(t.pdfProblems, M, y + 6);
    y += 10;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    for (const s of problems) {
      const wrapped = doc.splitTextToSize(safe(`• ${s}`), W - 2 * M);
      ensure(wrapped.length * 4.6 + 1);
      doc.text(wrapped, M, y + 4.5);
      y += wrapped.length * 4.6 + 1;
    }
    y += 4;
  }

  // legenda
  ensure(14 + LEGEND[lang].length * 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...INK);
  text(t.pdfLegend, M, y + 6);
  y += 10;
  doc.setFontSize(10);
  for (const [abbr, desc] of LEGEND[lang]) {
    doc.setFont('helvetica', 'bold');
    text(abbr, M, y + 4);
    doc.setFont('helvetica', 'normal');
    text(desc, M + 16, y + 4);
    y += 5;
  }

  // piè di pagina
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SOFT);
    text(`Gomitolo · ${project.name} · github.com/nickguti/gomitolo`, M, H - 8);
    text(t.pdfPage(i, pages), W - M, H - 8, { align: 'right' });
  }
  return doc.output('blob');
}
