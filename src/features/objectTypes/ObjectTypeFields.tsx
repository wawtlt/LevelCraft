import { useTranslation } from 'react-i18next';
import { FieldRow } from '@/components/ui/Fields';
import { IconButton } from '@/components/ui/IconButton';
import { fieldValue, findObjectType } from '@/core/model/objectTypes';
import type { MapObject } from '@/core/model/schema';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { FieldValueInput } from './TypeEditorDialog';

/** Type picker of an object (properties panel), with a shortcut to the type editor. */
export function ObjectTypePicker({ object }: { object: MapObject }) {
  const { t } = useTranslation();
  const types = useProjectStore((s) => s.project.objectTypes);
  const categories = [...new Set(types.map((type) => type.category))];
  const type = findObjectType(useProjectStore.getState().project, object.typeId);

  return (
    <FieldRow label={t('properties.type')}>
      <div className="flex items-center gap-1">
        <select
          aria-label={t('properties.type')}
          data-testid="prop-type"
          value={object.typeId ?? ''}
          onChange={(e) => useProjectStore.getState().setObjectsType([object.id], e.target.value === '' ? null : e.target.value)}
          className="h-7 w-full min-w-0 rounded-md border border-line bg-panel-raised px-1.5 text-xs text-fg outline-none hover:border-line-strong focus:border-accent"
        >
          <option value="">{t('properties.noType')}</option>
          {categories.map((category) => (
            <optgroup key={category} label={category || '—'}>
              {types
                .filter((candidate) => candidate.category === category)
                .map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        {type && (
          <IconButton icon="pencil" label={t('properties.editType')} onClick={() => useUiStore.getState().setEditingTypeId(type.id)} />
        )}
      </div>
    </FieldRow>
  );
}

/** Gives several selected objects one type at once (one undo step). */
export function ObjectsTypePicker({ objectIds }: { objectIds: readonly string[] }) {
  const { t } = useTranslation();
  const types = useProjectStore((s) => s.project.objectTypes);
  const objects = useProjectStore((s) => s.project.objects);
  const chosen = new Set(objects.filter((o) => objectIds.includes(o.id)).map((o) => o.typeId ?? ''));
  const value = chosen.size === 1 ? [...chosen][0]! : '*';
  return (
    <FieldRow label={t('properties.type')}>
      <select
        aria-label={t('properties.type')}
        data-testid="prop-type-multiple"
        value={value}
        onChange={(e) => {
          if (e.target.value === '*') return;
          useProjectStore.getState().setObjectsType(objectIds, e.target.value === '' ? null : e.target.value);
        }}
        className="h-7 w-full min-w-0 rounded-md border border-line bg-panel-raised px-1.5 text-xs text-fg outline-none hover:border-line-strong focus:border-accent"
      >
        {value === '*' && <option value="*">{t('properties.mixedTypes')}</option>}
        <option value="">{t('properties.noType')}</option>
        {types.map((type) => (
          <option key={type.id} value={type.id}>
            {type.category ? `${type.name} — ${type.category}` : type.name}
          </option>
        ))}
      </select>
    </FieldRow>
  );
}

/** Values of the object's type fields (stored in `object.properties`). */
export function ObjectTypeFieldValues({ object }: { object: MapObject }) {
  const project = useProjectStore((s) => s.project);
  const type = findObjectType(project, object.typeId);
  if (!type || type.fields.length === 0) return null;
  return (
    <>
      {type.fields.map((field) => (
        <FieldRow key={field.key} label={field.label || field.key}>
          <FieldValueInput
            field={field}
            value={fieldValue(object, field)}
            label={field.label || field.key}
            testId={`prop-field-${field.key}`}
            onCommit={(value) => useProjectStore.getState().setObjectProperty(object.id, field.key, value)}
          />
        </FieldRow>
      ))}
    </>
  );
}

/** Whether the object's type has fields to show. */
export function hasTypeFields(object: MapObject): boolean {
  return (findObjectType(useProjectStore.getState().project, object.typeId)?.fields.length ?? 0) > 0;
}
