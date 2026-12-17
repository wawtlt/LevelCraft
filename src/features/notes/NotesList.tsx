import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/layout/PanelSection';
import { Icon } from '@/components/ui/Icon';
import { floorsTopDown } from '@/core/model/floors';
import { linksOf, noteCategories } from '@/core/model/notes';
import { focusItem } from '@/features/links/focus';
import { isNoteSelected, useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';

const ALL = '\u0000all';
const NONE = '\u0000none';

/**
 * Note list: this floor or all floors (grouped top-down), filtered by category. A click
 * focuses the note (switching floors if needed); the chevron folds / unfolds it.
 */
export function NotesList() {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const selection = useSelectionStore((s) => s.selection);
  const [allFloors, setAllFloors] = useState(false);
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState('');
  const categories = useMemo(() => noteCategories(project), [project]);

  const floors = allFloors ? floorsTopDown(project.floors) : project.floors.filter((f) => f.id === activeFloorId);
  const matches = (c: string) => category === ALL || (category === NONE ? c.trim() === '' : c.trim() === category);
  const q = query.trim().toLocaleLowerCase();
  const found = (n: { title: string; body: string; category: string }) =>
    q === '' || [n.title, n.body, n.category].some((text) => text.toLocaleLowerCase().includes(q));
  const groups = floors
    .map((floor) => ({ floor, notes: project.notes.filter((n) => n.floorId === floor.id && matches(n.category) && found(n)) }))
    .filter((g) => g.notes.length > 0);

  return (
    <div className="flex min-h-full flex-col">
      <div className="flex shrink-0 items-center gap-1 border-b border-line px-2 py-1.5">
        <div role="group" className="flex rounded-md border border-line p-0.5 text-[11px]">
          {[false, true].map((all) => (
            <button
              key={String(all)}
              type="button"
              aria-pressed={allFloors === all}
              onClick={() => setAllFloors(all)}
              className="rounded px-1.5 py-0.5 text-fg-muted aria-pressed:bg-accent-soft aria-pressed:text-accent"
            >
              {all ? t('notes.allFloors') : t('notes.thisFloor')}
            </button>
          ))}
        </div>
        <select
          aria-label={t('properties.noteCategory')}
          data-testid="notes-category-filter"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-6 min-w-0 flex-1 rounded-md border border-line bg-panel-raised px-1 text-[11px] text-fg-muted outline-none"
        >
          <option value={ALL}>{t('notes.allCategories')}</option>
          <option value={NONE}>{t('notes.noCategory')}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="shrink-0 border-b border-line px-2 py-1.5">
        <input
          type="search"
          aria-label={t('notes.search')}
          placeholder={t('notes.search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-6 w-full rounded-md border border-line bg-panel-raised px-2 text-[11px] text-fg outline-none placeholder:text-fg-subtle focus:border-accent"
        />
      </div>
      {groups.length === 0 ? (
        <EmptyState>{t('notes.empty')}</EmptyState>
      ) : (
        <ul aria-label={t('notes.title')} data-testid="note-list" className="py-1">
          {groups.map(({ floor, notes }) => (
            <li key={floor.id}>
              {allFloors && <p className="px-3 pt-1.5 pb-0.5 text-[10px] font-semibold tracking-wide text-fg-subtle uppercase">{floor.name}</p>}
              <ul>
                {notes.map((note) => {
                  const selected = isNoteSelected(selection, note.id);
                  const linkCount = linksOf(project, { kind: 'note', id: note.id }).length;
                  return (
                    <li key={note.id} className="mx-1 flex items-center">
                      <button
                        type="button"
                        aria-label={note.collapsed ? t('notes.unfold') : t('notes.fold')}
                        title={note.collapsed ? t('notes.unfold') : t('notes.fold')}
                        onClick={() => useProjectStore.getState().updateNote(note.id, { collapsed: !note.collapsed })}
                        className="grid h-7 w-5 shrink-0 place-items-center text-fg-subtle hover:text-fg"
                      >
                        <Icon name={note.collapsed ? 'chevronRight' : 'chevronDown'} size={12} />
                      </button>
                      <button
                        type="button"
                        aria-label={note.title}
                        aria-pressed={selected}
                        onClick={() => focusItem({ kind: 'note', id: note.id })}
                        className={[
                          'flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left text-xs text-fg-muted',
                          selected ? 'bg-accent-soft' : 'hover:bg-panel-raised',
                        ].join(' ')}
                      >
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: note.color }} />
                        <span className="min-w-0 flex-1 truncate text-fg">{note.title}</span>
                        {note.category && (
                          <span className="max-w-[40%] shrink truncate rounded px-1 text-[10px]" style={{ color: note.color }}>
                            {note.category}
                          </span>
                        )}
                        {linkCount > 0 && (
                          <span className="shrink-0 font-mono text-[10px] text-fg-subtle" title={t('notes.linkCount', { n: linkCount })}>
                            ⟷{linkCount}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
