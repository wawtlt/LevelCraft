import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePersistenceStore, type SaveStatus } from '@/features/persistence/persistenceStore';
import { useProjectStore } from '@/stores/projectStore';

const STATUS_DOT: Record<SaveStatus, string> = {
  new: 'bg-fg-subtle',
  pending: 'bg-amber-400',
  saving: 'bg-amber-400',
  saved: 'bg-emerald-400',
  error: 'bg-red-500',
};

/** Approximate width in character columns: full-width (CJK) characters count as two. */
function textColumns(text: string): number {
  let columns = 0;
  for (const char of text) columns += char.codePointAt(0)! > 0x2e7f ? 2 : 1;
  return columns;
}

/** Editable project name and the save status, in the top toolbar. */
export function ProjectTitle() {
  const { t } = useTranslation();
  const name = useProjectStore((s) => s.project.name);
  const status = usePersistenceStore((s) => s.status);
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    if (draft !== null) useProjectStore.getState().renameProject(draft);
    setDraft(null);
  };

  return (
    <div className="flex min-w-[5rem] shrink items-center gap-2 lg:min-w-[6rem]">
      <input
        type="text"
        aria-label={t('project.nameLabel')}
        placeholder={t('project.untitled')}
        value={draft ?? name}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            setDraft(null);
            // Blur after the reset so the old name is not committed.
            requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
          }
        }}
        size={Math.max(8, Math.min(32, textColumns((draft ?? name) || t('project.untitled')) + 1))}
        className="h-7 w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 text-xs text-fg outline-none placeholder:text-fg-subtle hover:border-line focus:border-accent focus:bg-panel-raised"
      />
      <span
        data-testid="save-status"
        data-status={status}
        title={`${t(`project.status.${status}`)} — ${t('project.statusHint')}`}
        className="flex shrink-0 items-center gap-1.5 text-[11px] text-fg-subtle"
      >
        <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} aria-hidden="true" />
        {/* Narrow windows show only the colored dot; the text stays for screen readers. */}
        <span className="sr-only xl:not-sr-only">{t(`project.status.${status}`)}</span>
      </span>
    </div>
  );
}
