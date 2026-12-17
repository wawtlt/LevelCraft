import { useMemo, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { layerItemCount } from '@/core/model/layers';
import type { Layer } from '@/core/model/schema';
import { nextObjectName } from '@/features/objects/naming';
import { useProjectStore } from '@/stores/projectStore';

/** Display name of a layer ("" = the localized default name). */
export function useLayerName() {
  const { t } = useTranslation();
  return (layer: Pick<Layer, 'name'>) => layer.name || t('layers.defaultName');
}

/**
 * Project layers (shared by all floors), top of the list = drawn on top. Click a layer to
 * make it active (new items go there), double-click to rename; eye / lock toggles per row.
 */
export function LayersPanel() {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const activeLayerId = useProjectStore((s) => s.activeLayerId);
  const store = useProjectStore.getState;
  const layerName = useLayerName();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Layer | null>(null);

  const layers = project.layers;
  const active = layers.find((l) => l.id === activeLayerId) ?? layers.at(-1)!;
  const activeIndex = layers.indexOf(active);
  const counts = useMemo(() => new Map(project.layers.map((l) => [l.id, layerItemCount(project, l.id)])), [project]);
  // Items of a deleted layer move to the layer below it (or above, for the bottom layer).
  const deleteTarget = pendingDelete ? layers[layers.indexOf(pendingDelete) - 1] ?? layers[layers.indexOf(pendingDelete) + 1] : undefined;

  const commitRename = (layer: Layer, value: string) => {
    setRenamingId(null);
    const name = value.trim();
    if (name !== layer.name) store().updateLayer(layer.id, { name });
  };
  const onRenameKey = (layer: Layer, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitRename(layer, e.currentTarget.value);
    if (e.key === 'Escape') setRenamingId(null);
  };
  const requestDelete = (layer: Layer) => {
    if ((counts.get(layer.id) ?? 0) === 0) store().removeLayer(layer.id, null);
    else setPendingDelete(layer);
  };

  return (
    <div data-testid="layers-panel" className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-0.5 border-b border-line px-1 py-0.5">
        <IconButton
          icon="plus"
          label={t('layers.add')}
          onClick={() => store().addLayer(nextObjectName(t('layers.newName'), layers.map((l) => l.name)))}
        />
        <IconButton icon="arrowUp" label={t('layers.moveUp')} disabled={activeIndex >= layers.length - 1} onClick={() => store().moveLayer(active.id, 'up')} />
        <IconButton icon="arrowDown" label={t('layers.moveDown')} disabled={activeIndex <= 0} onClick={() => store().moveLayer(active.id, 'down')} />
        <IconButton icon="pencil" label={t('layers.rename')} onClick={() => setRenamingId(active.id)} />
        <IconButton
          icon="copy"
          label={t('layers.duplicate')}
          onClick={() => store().duplicateLayer(active.id, t('layers.copyName', { name: layerName(active) }))}
        />
        <span className="flex-1" />
        <IconButton icon="trash" label={t('layers.delete')} disabled={layers.length <= 1} onClick={() => requestDelete(active)} />
      </div>
      <ul aria-label={t('layers.title')} className="min-h-0 flex-1 overflow-auto py-1">
        {[...layers].reverse().map((layer) => {
          const isActive = layer.id === active.id;
          const name = layerName(layer);
          const count = counts.get(layer.id) ?? 0;
          return (
            <li key={layer.id} data-testid="layer-row" data-layer-id={layer.id} className="mx-1 flex items-center gap-0.5">
              <IconButton
                icon={layer.visible ? 'eye' : 'eyeOff'}
                label={t('layers.show', { name })}
                active={layer.visible}
                onClick={() => store().updateLayer(layer.id, { visible: !layer.visible })}
              />
              <IconButton
                icon={layer.locked ? 'lock' : 'unlock'}
                label={t('layers.lock', { name })}
                active={layer.locked}
                onClick={() => store().updateLayer(layer.id, { locked: !layer.locked })}
              />
              {renamingId === layer.id ? (
                <input
                  autoFocus
                  aria-label={t('layers.nameLabel')}
                  defaultValue={layer.name}
                  placeholder={t('layers.defaultName')}
                  onFocus={(e) => e.currentTarget.select()}
                  onKeyDown={(e) => onRenameKey(layer, e)}
                  onBlur={(e) => commitRename(layer, e.currentTarget.value)}
                  className="h-7 min-w-0 flex-1 rounded-md border border-accent bg-app px-2 text-xs text-fg outline-none"
                />
              ) : (
                <button
                  type="button"
                  aria-label={name}
                  aria-current={isActive ? 'true' : undefined}
                  title={t('layers.renameHint')}
                  onClick={() => store().setActiveLayer(layer.id)}
                  onDoubleClick={() => setRenamingId(layer.id)}
                  className={[
                    'flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md px-2 text-left text-xs',
                    isActive ? 'bg-accent-soft text-fg' : 'text-fg-muted hover:bg-panel-raised hover:text-fg',
                    layer.visible ? '' : 'opacity-50',
                  ].join(' ')}
                >
                  {isActive && <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" title={t('layers.active')} />}
                  <span className={`min-w-0 flex-1 truncate ${layer.name ? '' : 'italic'}`}>{name}</span>
                  <span className="font-mono text-[11px] text-fg-subtle tabular-nums" title={t('layers.count', { n: count })}>
                    {count}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="shrink-0 border-t border-line px-3 py-1.5 text-[11px] leading-snug text-fg-subtle">{t('layers.hint')}</p>

      <ConfirmDialog
        open={pendingDelete !== null}
        danger
        title={t('layers.deleteTitle')}
        message={t('layers.deleteMessage', {
          name: pendingDelete ? layerName(pendingDelete) : '',
          n: pendingDelete ? (counts.get(pendingDelete.id) ?? 0) : 0,
          target: deleteTarget ? layerName(deleteTarget) : '',
        })}
        secondaryLabel={deleteTarget ? t('layers.moveItems', { target: layerName(deleteTarget) }) : undefined}
        onSecondary={() => {
          if (pendingDelete && deleteTarget) store().removeLayer(pendingDelete.id, deleteTarget.id);
          setPendingDelete(null);
        }}
        confirmLabel={t('layers.deleteItems')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          if (pendingDelete) store().removeLayer(pendingDelete.id, null);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}

/** Small lock / eye-off marker for list rows of items on locked or hidden layers. */
export function LayerStateMark({ layer }: { layer: Layer | undefined }) {
  if (!layer || (layer.visible && !layer.locked)) return null;
  return <Icon name={layer.visible ? 'lock' : 'eyeOff'} size={12} className="shrink-0 text-fg-subtle" />;
}
