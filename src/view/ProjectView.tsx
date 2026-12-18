// Vista 3D di tutti i pezzi visibili del progetto. Ogni pezzo ha la sua simulazione (Web Worker);
// a ogni modifica riparte dalle posizioni precedenti.

import { useEffect, useRef, useState } from 'react';
import type { Lang, PieceEval } from '../core/types';
import { ShapeSim } from '../sim/shapeSim';
import { stitchLabel } from './labels';
import { SceneViewer } from './viewer';

export interface ViewPiece {
  id: string;
  ev: PieceEval;
  /** colore di ogni punto (indice = id del punto) */
  colors?: (string | null)[];
  /** punti selezionati (modalità Colora) */
  selected?: Set<number>;
}

interface Props {
  pieces: ViewPiece[];
  lang: Lang;
  /** cambia per ripartire da zero e inquadrare di nuovo */
  resetKey?: string | number;
  onPick?: (p: { pieceId: string; lineId: string | null; stitchId: number; long: boolean } | null) => void;
  /** modalità Colora: il tocco seleziona invece di mostrare l'etichetta */
  colorMode?: boolean;
  /** riceve la scena, per scattare le foto del modello (esportazione, anteprime) */
  onViewer?: (v: SceneViewer | null) => void;
  /** quando cambia, l'etichetta del punto toccato sparisce */
  tipResetKey?: string;
  children?: React.ReactNode;
}

export function ProjectView({ pieces, lang, resetKey, onPick, tipResetKey, colorMode, onViewer, children }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<SceneViewer | null>(null);
  const sims = useRef(new Map<string, ShapeSim>());
  const evs = useRef(new Map<string, PieceEval>());
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const [moving, setMoving] = useState(false);
  const movingSet = useRef(new Set<string>());
  const pickCb = useRef(onPick);
  const onViewerRef = useRef(onViewer);
  const langRef = useRef(lang);
  const colorRef = useRef(!!colorMode);
  useEffect(() => { pickCb.current = onPick; langRef.current = lang; colorRef.current = !!colorMode; });
  useEffect(() => { if (viewer.current) viewer.current.pickHighlight = !colorMode; setTip(null); }, [colorMode]);

  useEffect(() => {
    const v = new SceneViewer(host.current!, (p) => {
      if (!p) { setTip(null); pickCb.current?.(null); return; }
      const ev = evs.current.get(p.pieceId);
      if (!ev) return;
      if (!colorRef.current) setTip({ text: stitchLabel(ev, p.stitchId, langRef.current), x: p.x, y: p.y });
      pickCb.current?.({ pieceId: p.pieceId, lineId: ev.stitches[p.stitchId]?.lineId ?? null, stitchId: p.stitchId, long: p.long });
    });
    viewer.current = v;
    onViewerRef.current?.(v);
    if (import.meta.env.DEV) (window as unknown as { __gomitoloViewer: unknown }).__gomitoloViewer = v;
    // vista di debug del grafo (solo nodi e collegamenti): indirizzo con ?grafo
    if (new URLSearchParams(window.location.search).has('grafo')) v.setDebugGraph(true);
    const simMap = sims.current;
    const evMap = evs.current;
    const colorsMap = lastColors.current;
    const selMap = lastSel.current;
    const moving = movingSet.current;
    return () => {
      for (const s of simMap.values()) s.dispose();
      simMap.clear();
      // la vista riparte da zero: tutti i pezzi vanno ridisegnati
      evMap.clear();
      colorsMap.clear();
      selMap.clear();
      moving.clear();
      onViewerRef.current?.(null);
      v.dispose();
      viewer.current = null;
    };
  }, []);

  // pezzi: crea / aggiorna / elimina le simulazioni
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    const ids = new Set(pieces.map((p) => p.id));
    for (const [id, s] of sims.current) {
      if (!ids.has(id)) { s.dispose(); sims.current.delete(id); v.removePiece(id); evs.current.delete(id); movingSet.current.delete(id); }
    }
    for (const p of pieces) {
      if (evs.current.get(p.id) === p.ev) continue;
      evs.current.set(p.id, p.ev);
      let s = sims.current.get(p.id);
      if (!s) {
        const id = p.id;
        s = new ShapeSim((f) => {
          viewer.current?.setPiece(id, f.graph, f.pos, f.moving);
          if (f.moving) movingSet.current.add(id); else movingSet.current.delete(id);
          setMoving(movingSet.current.size > 0);
          if (import.meta.env.DEV) (window as unknown as { __gomitoloFrames: Record<string, unknown> }).__gomitoloFrames = {
            ...((window as unknown as { __gomitoloFrames?: Record<string, unknown> }).__gomitoloFrames ?? {}), [id]: f,
          };
        });
        sims.current.set(p.id, s);
      }
      s.update(p.ev);
    }
    v.setOrder(pieces.map((p) => p.id));
  }, [pieces]);

  // colori e selezione: si passano alla scena quando cambiano
  const lastColors = useRef(new Map<string, unknown>());
  const lastSel = useRef(new Map<string, unknown>());
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    for (const p of pieces) {
      const cols = p.colors ?? [];
      if (lastColors.current.get(p.id) !== p.colors) { lastColors.current.set(p.id, p.colors); v.setColors(p.id, cols); }
      if (lastSel.current.get(p.id) !== p.selected) { lastSel.current.set(p.id, p.selected); v.setSelection(p.id, p.selected ?? new Set()); }
    }
  }, [pieces]);

  useEffect(() => {
    if (resetKey === undefined) return;
    viewer.current?.refit();
    for (const [id, s] of sims.current) {
      const ev = evs.current.get(id);
      if (ev) s.reset(ev);
    }
  }, [resetKey]);

  // l'etichetta sparisce quando cambia lo schema
  const sig = pieces.map((p) => p.id).join();
  useEffect(() => { setTip(null); }, [sig, tipResetKey]);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTip(null));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="stitch-view">
      <div ref={host} className="stitch-view__canvas" />
      {tip && (
        <div className="stitch-view__tip" style={{ left: tip.x, top: tip.y }} role="status">
          {tip.text}
        </div>
      )}
      {moving && <div className="stitch-view__busy" aria-hidden>●</div>}
      {children}
    </div>
  );
}
