// Elenco dei progetti salvati sul dispositivo: apri, duplica, elimina (con conferma), importa.

import { useRef, useState } from 'react';
import type { Lang } from '../core/types';
import { UI } from '../i18n/ui';
import type { ProjectSummary } from '../storage/db';
import { Dialog } from './Dialog';
import { IconCopy, IconImport, IconTrash } from './icons';

interface Props {
  lang: Lang;
  projects: ProjectSummary[];
  onOpen: (id: string) => void;
  onNew: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onImport: (file: File) => void;
}

function when(ts: number, lang: Lang): string {
  const d = new Date(ts);
  const loc = lang === 'en' ? 'en-US' : lang;
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
}

export function ProjectsScreen({ lang, projects, onOpen, onNew, onDuplicate, onDelete, onImport }: Props) {
  const t = UI[lang];
  const file = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState<ProjectSummary | null>(null);
  return (
    <div className="projects">
      <div className="projects__head">
        <h1>{t.projects}</h1>
        <button type="button" className="btn" onClick={() => file.current?.click()}>
          <span className="btn__icon"><IconImport /></span>{t.importJson}
        </button>
        <input ref={file} type="file" accept=".json,application/json" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onImport(f); e.target.value = ''; }} />
      </div>
      <div className="projects__grid">
        <button type="button" className="project-card project-card--new" onClick={onNew}>
          <span className="project-card__plus">+</span>
          <span className="project-card__name">{t.newProject}</span>
        </button>
        {projects.map((p) => (
          <div key={p.id} className="project-card">
            <button type="button" className="project-card__open" onClick={() => onOpen(p.id)} aria-label={`${t.open} ${p.name}`}>
              <span className="project-card__thumb">{p.thumb ? <img src={p.thumb} alt="" /> : <img src="/favicon.svg" alt="" className="is-placeholder" />}</span>
              <span className="project-card__name">{p.name}</span>
              <span className="project-card__meta">{t.piecesCount(p.pieceCount)} · {t.roundsCount(p.roundCount)}</span>
              <span className="project-card__meta">{t.updated(when(p.updatedAt, lang))}</span>
            </button>
            <div className="project-card__tools">
              <button type="button" className="icon-btn" aria-label={t.duplicate} title={t.duplicate} onClick={() => onDuplicate(p.id)}><IconCopy /></button>
              <button type="button" className="icon-btn icon-btn--danger" aria-label={t.delete} title={t.delete} onClick={() => setConfirm(p)}><IconTrash /></button>
            </div>
          </div>
        ))}
      </div>
      {projects.length === 0 && <p className="projects__empty">{t.noProjectsYet}</p>}
      {confirm && (
        <Dialog title={t.delete} onClose={() => setConfirm(null)} actions={
          <>
            <button type="button" className="btn" onClick={() => setConfirm(null)}>{t.cancel}</button>
            <button type="button" className="btn btn--danger" onClick={() => { onDelete(confirm.id); setConfirm(null); }}>{t.delete}</button>
          </>
        }>
          <p>{t.confirmDeleteProject(confirm.name)}</p>
        </Dialog>
      )}
    </div>
  );
}
