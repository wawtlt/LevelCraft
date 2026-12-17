import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldRow, NumberField, SwatchField, TextAreaField, TextField } from '@/components/ui/Fields';
import { Icon } from '@/components/ui/Icon';
import { NOTE_COLORS, noteCategories } from '@/core/model/notes';
import type { Note } from '@/core/model/schema';
import { ItemLinks } from '@/features/links/LinkFields';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';

/** Properties of a selected note: text, look, place, its link lines; duplicate / delete. */
export function NoteProperties({
  note,
  section,
  danger,
  extra,
}: {
  note: Note;
  section: (title: string, children: ReactNode) => ReactNode;
  danger: (label: string, onClick: () => void) => ReactNode;
  /** Extra rows above the buttons (e.g. the layer picker). */
  extra?: ReactNode;
}) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const categories = useMemo(() => noteCategories(project), [project]);
  const update = (patch: Parameters<ReturnType<typeof useProjectStore.getState>['updateNote']>[1]) =>
    useProjectStore.getState().updateNote(note.id, patch);

  return (
    <>
      {section(
        t('properties.note'),
        <>
          <FieldRow label={t('properties.noteTitle')}>
            <TextField label={t('properties.noteTitle')} testId="prop-note-title" value={note.title} onCommit={(title) => update({ title })} />
          </FieldRow>
          <FieldRow label={t('properties.noteCategory')}>
            <TextField
              label={t('properties.noteCategory')}
              testId="prop-note-category"
              value={note.category}
              allowEmpty
              list="note-categories"
              onCommit={(category) => update({ category })}
            />
            <datalist id="note-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </FieldRow>
          <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
            {t('properties.noteBody')}
            <TextAreaField label={t('properties.noteBody')} testId="prop-note-body" rows={6} value={note.body} onCommit={(body) => update({ body })} />
          </label>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              data-testid="prop-note-collapsed"
              checked={note.collapsed}
              onChange={(e) => update({ collapsed: e.target.checked })}
              className="accent-accent"
            />
            {t('properties.noteCollapsed')}
          </label>
          <SwatchField label={t('properties.noteColor')} value={note.color} colors={NOTE_COLORS} onCommit={(color) => update({ color })} />
        </>,
      )}
      {section(
        t('properties.position'),
        <>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label={t('properties.x')} testId="prop-x" value={note.x} onCommit={(x) => update({ x })} />
            <NumberField label={t('properties.y')} testId="prop-y" value={note.y} onCommit={(y) => update({ y })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <NumberField label="W" testId="prop-width" value={note.width} onCommit={(width) => update({ width })} />
            <NumberField label="H" testId="prop-height" value={note.height} onCommit={(height) => update({ height })} />
          </div>
        </>,
      )}
      {section(t('properties.links'), <ItemLinks end={{ kind: 'note', id: note.id }} floorId={note.floorId} />)}
      <div className="flex flex-col gap-2 px-3 py-3">
        {extra}
        <button
          type="button"
          onClick={() => {
            const copy = useProjectStore.getState().duplicateNote(note.id);
            useSelectionStore.getState().select({ objectIds: [], stops: [], noteIds: [copy.id] });
          }}
          className="flex h-7 items-center justify-center gap-1.5 rounded-md border border-line text-xs text-fg-muted hover:border-line-strong hover:text-fg"
        >
          <Icon name="copy" size={13} />
          {t('properties.duplicateNote')}
        </button>
        {danger(t('properties.deleteNote'), () =>
          useProjectStore.getState().removeItems({ objectIds: [], stops: [], noteIds: [note.id] }),
        )}
      </div>
    </>
  );
}
