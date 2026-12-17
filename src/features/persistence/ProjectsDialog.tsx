import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconButton } from '@/components/ui/IconButton';
import { DialogButton, Modal } from '@/components/ui/Modal';
import { useProjectStore } from '@/stores/projectStore';
import type { ProjectSummary } from './db';
import { deleteProject, importProjectText, listProjects, openProject } from './persistenceStore';

const MAX_ERRORS_SHOWN = 6;

/** "Open": saved projects in this browser, plus JSON import. */
export function ProjectsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const currentId = useProjectStore((s) => s.project.id);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [problem, setProblem] = useState<{ title: string; errors: string[] } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setProjects(await listProjects());
    } catch (error) {
      setProblem({ title: t('projects.openFailed'), errors: [String(error)] });
    }
  }, [t]);

  useEffect(() => {
    if (!open) return;
    setProblem(null);
    void refresh();
  }, [open, refresh]);

  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

  const onOpen = async (id: string) => {
    const result = await openProject(id);
    if (result.ok) onClose();
    else setProblem({ title: t('projects.openFailed'), errors: result.errors });
  };

  const onImport = async (file: File) => {
    const result = await importProjectText(await file.text());
    if (result.ok) onClose();
    else setProblem({ title: t('projects.importFailed', { name: file.name }), errors: result.errors });
  };

  return (
    <Modal
      open={open}
      title={t('projects.title')}
      onClose={onClose}
      footer={
        <>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="hidden"
            data-testid="import-json-input"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void onImport(file);
            }}
          />
          <DialogButton onClick={() => fileInput.current?.click()}>{t('projects.importJson')}</DialogButton>
          <div className="flex-1" />
          <DialogButton onClick={onClose}>{t('projects.close')}</DialogButton>
        </>
      }
    >
      {problem && (
        <div role="alert" className="mb-3 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          <p className="font-medium">{problem.title}</p>
          <ul className="mt-1 list-disc pl-4 font-mono text-[11px] break-all">
            {problem.errors.slice(0, MAX_ERRORS_SHOWN).map((error) => (
              <li key={error}>{error}</li>
            ))}
            {problem.errors.length > MAX_ERRORS_SHOWN && <li>…</li>}
          </ul>
        </div>
      )}

      {projects.length === 0 ? (
        <p className="py-6 text-center text-xs text-fg-subtle">{t('projects.empty')}</p>
      ) : (
        <ul aria-label={t('projects.title')} data-testid="project-list" className="-mx-2 flex flex-col">
          {projects.map((project) => {
            const name = project.name || t('project.untitled');
            const isCurrent = project.id === currentId;
            return (
              <li key={project.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-panel">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-fg">{name}</p>
                  <p className="text-[11px] text-fg-subtle">
                    {t('projects.updated', { date: dateFormat.format(project.updatedAt) })} ·{' '}
                    {t('projects.counts', { n: project.floorCount, m: project.objectCount })}
                  </p>
                </div>
                {isCurrent ? (
                  <span className="rounded bg-accent-soft px-2 py-0.5 text-[11px] text-accent">{t('projects.current')}</span>
                ) : (
                  <>
                    <DialogButton ariaLabel={`${t('projects.open')}: ${name}`} onClick={() => void onOpen(project.id)}>
                      {t('projects.open')}
                    </DialogButton>
                    <IconButton icon="trash" label={`${t('projects.delete')}: ${name}`} onClick={() => setPendingDelete(project)} />
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        danger
        title={t('projects.delete')}
        message={t('projects.deleteMessage', { name: pendingDelete?.name || t('project.untitled') })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          const target = pendingDelete;
          setPendingDelete(null);
          if (target) void deleteProject(target.id).then(refresh);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </Modal>
  );
}
