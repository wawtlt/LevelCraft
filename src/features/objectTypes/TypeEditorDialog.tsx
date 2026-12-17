import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ColorField, FieldRow, NumberField, SelectField, SwatchField, TextAreaField, TextField } from '@/components/ui/Fields';
import { IconButton } from '@/components/ui/IconButton';
import { DialogButton, Modal } from '@/components/ui/Modal';
import { findKitType } from '@/core/kits/kits';
import { createField, defaultForKind, objectsOfType } from '@/core/model/objectTypes';
import { FIELD_KINDS, OBJECT_SHAPES, type FieldValue, type ObjectType, type ObjectTypeField } from '@/core/model/schema';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { kitTypeName } from './kitText';
import { MAP_ICON_IDS, mapIconPath } from './mapIcons';
import { TypeSwatch } from './TypeSwatch';

const TYPE_COLORS = ['#22c55e', '#3b82f6', '#ef4444', '#f59e0b', '#facc15', '#a78bfa', '#ec4899', '#06b6d4', '#94a3b8', '#78716c'];

const positive = (value: number) => {
  if (!(value > 0)) throw new Error('must be positive');
  return value;
};

/** Default-value input matching a field's kind. */
export function FieldValueInput({
  field,
  value,
  label,
  testId,
  onCommit,
}: {
  field: ObjectTypeField;
  value: FieldValue;
  label: string;
  testId?: string;
  onCommit: (value: FieldValue) => void;
}) {
  switch (field.kind) {
    case 'number':
      return <NumberField label={label} testId={testId} value={typeof value === 'number' ? value : 0} onCommit={onCommit} />;
    case 'boolean':
      return (
        <input
          type="checkbox"
          aria-label={label}
          data-testid={testId}
          checked={value === true}
          onChange={(e) => onCommit(e.target.checked)}
          className="accent-accent"
        />
      );
    case 'color':
      return <ColorField label={label} value={typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'} onCommit={onCommit} />;
    case 'select': {
      const current = String(value);
      const options = field.options.includes(current) || current === '' ? field.options : [current, ...field.options];
      return (
        <SelectField
          label={label}
          testId={testId}
          value={current}
          options={[...(current === '' ? [{ value: '', label: '—' }] : []), ...options.map((o) => ({ value: o, label: o }))]}
          onChange={onCommit}
        />
      );
    }
    default:
      return <TextField label={label} testId={testId} value={String(value)} allowEmpty onCommit={onCommit} />;
  }
}

function FieldEditor({ type, field, index }: { type: ObjectType; field: ObjectTypeField; index: number }) {
  const { t } = useTranslation();
  const store = useProjectStore.getState;
  const [keyError, setKeyError] = useState(false);
  const setField = (patch: Partial<ObjectTypeField>) =>
    store().updateObjectType(type.id, { fields: type.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)) });
  const name = field.label || field.key;

  return (
    <li data-testid="type-field" className="flex flex-col gap-1.5 rounded-md border border-line p-2">
      <div className="flex items-center gap-2">
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
          <TextField label={t('typeEditor.fieldLabel')} testId="type-field-label" value={field.label} onCommit={(label) => setField({ label })} />
          <TextField
            label={t('typeEditor.fieldKey')}
            testId="type-field-key"
            value={field.key}
            onCommit={(key) => {
              try {
                store().renameFieldKey(type.id, field.key, key);
                setKeyError(false);
              } catch (error) {
                setKeyError(true);
                throw error;
              }
            }}
          />
        </div>
        <IconButton
          icon="trash"
          label={t('typeEditor.removeField', { name })}
          onClick={() => store().updateObjectType(type.id, { fields: type.fields.filter((_, i) => i !== index) })}
        />
      </div>
      {keyError && <p className="text-[11px] text-red-400">{t('typeEditor.invalidKey')}</p>}
      <FieldRow label={t('typeEditor.fieldKind')}>
        <SelectField
          label={t('typeEditor.fieldKind')}
          testId="type-field-kind"
          value={field.kind}
          options={FIELD_KINDS.map((kind) => ({ value: kind, label: t(`typeEditor.kinds.${kind}`) }))}
          onChange={(kind) => setField({ kind, default: defaultForKind({ kind, options: field.options }), sequence: false })}
        />
      </FieldRow>
      {field.kind === 'select' && (
        <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
          {t('typeEditor.options')}
          <TextAreaField
            label={t('typeEditor.options')}
            testId="type-field-options"
            rows={3}
            value={field.options.join('\n')}
            onCommit={(text) => {
              const options = [...new Set(text.split('\n').map((o) => o.trim()).filter(Boolean))];
              setField({ options, default: options.includes(String(field.default)) ? field.default : (options[0] ?? '') });
            }}
          />
        </label>
      )}
      <FieldRow label={t('typeEditor.default')}>
        <FieldValueInput field={field} value={field.default} label={t('typeEditor.default')} onCommit={(value) => setField({ default: value })} />
      </FieldRow>
      {field.kind === 'number' && (
        <label className="flex items-center gap-2 text-[11px] text-fg-muted">
          <input type="checkbox" checked={field.sequence} onChange={(e) => setField({ sequence: e.target.checked })} className="accent-accent" />
          {t('typeEditor.sequence')}
        </label>
      )}
    </li>
  );
}

/**
 * Editor for one object type (opened from the library or the properties panel). Every change
 * applies at once and is one undo step; objects of the type follow (color, shape, icon).
 */
export function TypeEditorDialog() {
  const { t } = useTranslation();
  const typeId = useUiStore((s) => s.editingTypeId);
  const setEditingTypeId = useUiStore((s) => s.setEditingTypeId);
  const project = useProjectStore((s) => s.project);
  const type = project.objectTypes.find((candidate) => candidate.id === typeId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const categories = useMemo(() => [...new Set(project.objectTypes.map((c) => c.category).filter(Boolean))].sort(), [project.objectTypes]);
  const close = () => setEditingTypeId(null);
  const store = useProjectStore.getState;

  if (!type) return null;
  const update = (patch: Parameters<ReturnType<typeof store>['updateObjectType']>[1]) => store().updateObjectType(type.id, patch);
  const used = objectsOfType(project, type.id).length;
  const [sourceKit, sourceKey] = type.source.split('.');
  const sourceName = sourceKit && sourceKey && findKitType(sourceKit, sourceKey) ? kitTypeName(sourceKit, sourceKey) : null;

  return (
    <>
      <Modal
        open
        title={t('typeEditor.title')}
        onClose={close}
        width="w-[34rem]"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="mr-auto h-7 rounded-md px-3 text-xs text-red-400 hover:bg-red-500/10"
            >
              {t('typeEditor.deleteType')}
            </button>
            <DialogButton primary onClick={close}>
              {t('typeEditor.done')}
            </DialogButton>
          </>
        }
      >
        <div data-testid="type-editor" className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <TypeSwatch shape={type.shape} color={type.color} icon={type.icon} size={40} />
            <div className="min-w-0 flex-1 text-[11px] leading-relaxed text-fg-subtle">
              {sourceName && <p>{t('typeEditor.source', { name: sourceName })}</p>}
              <p>{t('typeEditor.usedBy', { n: used })}</p>
            </div>
          </div>
          <FieldRow label={t('typeEditor.name')}>
            <TextField label={t('typeEditor.name')} testId="type-name" value={type.name} onCommit={(name) => update({ name })} />
          </FieldRow>
          <FieldRow label={t('typeEditor.category')}>
            <TextField
              label={t('typeEditor.category')}
              testId="type-category"
              value={type.category}
              allowEmpty
              list="type-categories"
              onCommit={(category) => update({ category })}
            />
            <datalist id="type-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </FieldRow>
          <FieldRow label={t('typeEditor.shape')}>
            <SelectField
              label={t('typeEditor.shape')}
              testId="type-shape"
              value={type.shape}
              options={OBJECT_SHAPES.map((shape) => ({ value: shape, label: t(`typeEditor.shapes.${shape}`) }))}
              onChange={(shape) => update({ shape })}
            />
          </FieldRow>
          <FieldRow label={t('typeEditor.color')}>
            <SwatchField label={t('typeEditor.color')} value={type.color} colors={TYPE_COLORS} onCommit={(color) => update({ color })} />
          </FieldRow>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              data-testid="type-blocks-sight"
              checked={type.blocksSight}
              onChange={(e) => update({ blocksSight: e.target.checked })}
              className="accent-accent"
            />
            {t('typeEditor.blocksSight')}
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-[11px] text-fg-muted">{t('typeEditor.icon')}</span>
            <div role="group" aria-label={t('typeEditor.icon')} className="flex flex-wrap gap-1">
              {['', ...MAP_ICON_IDS].map((icon) => (
                <button
                  key={icon || 'none'}
                  type="button"
                  aria-pressed={type.icon === icon}
                  aria-label={icon || t('typeEditor.noIcon')}
                  title={icon || t('typeEditor.noIcon')}
                  onClick={() => update({ icon })}
                  className="grid h-7 w-7 place-items-center rounded-md border border-line text-fg-muted hover:border-line-strong hover:text-fg aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent"
                >
                  {icon === '' ? (
                    <span aria-hidden="true">∅</span>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                      <path d={mapIconPath(icon) ?? ''} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] text-fg-muted">{t('typeEditor.defaultSize')}</span>
            <div className="grid grid-cols-2 gap-2">
              <NumberField label="W" testId="type-width" value={type.width} onCommit={(width) => update({ width: positive(width) })} />
              <NumberField label="H" testId="type-height" value={type.height} onCommit={(height) => update({ height: positive(height) })} />
            </div>
          </div>
          <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
            {t('typeEditor.description')}
            <TextAreaField
              label={t('typeEditor.description')}
              testId="type-description"
              rows={3}
              value={type.description}
              onCommit={(description) => update({ description })}
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wide text-fg-subtle uppercase">{t('typeEditor.fields')}</span>
              <button
                type="button"
                onClick={() => update({ fields: [...type.fields, createField(type.fields, t('typeEditor.fieldDefaultLabel'))] })}
                className="h-6 rounded-md border border-line px-2 text-[11px] text-fg-muted hover:border-line-strong hover:text-fg"
              >
                + {t('typeEditor.addField')}
              </button>
            </div>
            <p className="text-[11px] leading-relaxed text-fg-subtle">{t('typeEditor.fieldsHint')}</p>
            <ul className="flex flex-col gap-2">
              {type.fields.map((field, index) => (
                <FieldEditor key={`${index}-${field.key}`} type={type} field={field} index={index} />
              ))}
            </ul>
          </div>
        </div>
      </Modal>
      <ConfirmDialog
        open={confirmDelete}
        title={t('typeEditor.deleteTitle')}
        message={t('typeEditor.deleteMessage', { name: type.name, n: used })}
        confirmLabel={t('typeEditor.deleteType')}
        cancelLabel={t('common.cancel')}
        danger
        onConfirm={() => {
          setConfirmDelete(false);
          if (useUiStore.getState().placeType?.kind === 'type') useUiStore.getState().setPlaceType(null);
          close();
          store().removeObjectType(type.id);
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
