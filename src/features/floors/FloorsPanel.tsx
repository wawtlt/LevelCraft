import { useMemo, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PanelSection } from '@/components/layout/PanelSection';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { floorCategory, floorsTopDown, type FloorCategory, type FloorPosition } from '@/core/model/floors';
import type { Floor } from '@/core/model/schema';
import { useProjectStore } from '@/stores/projectStore';

const CATEGORY_STYLE: Record<FloorCategory, string> = {
  roof: 'text-sky-300 border-sky-400/40',
  upper: 'text-fg-muted border-line-strong',
  ground: 'text-emerald-300 border-emerald-400/40',
  basement: 'text-amber-300 border-amber-400/40',
};

const ADD_BUTTONS: ReadonlyArray<{ position: FloorPosition; key: 'floors.addAbove' | 'floors.addBasement' | 'floors.addRoof' }> = [
  { position: 'above', key: 'floors.addAbove' },
  { position: 'basement', key: 'floors.addBasement' },
  { position: 'roof', key: 'floors.addRoof' },
];

export function FloorsPanel({ className }: { className?: string }) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const { setActiveFloor, addFloor, duplicateFloor, removeFloor, renameFloor } = useProjectStore.getState();

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Floor | null>(null);

  const floors = useMemo(() => floorsTopDown(project.floors), [project.floors]);
  const objectCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const object of project.objects) counts.set(object.floorId, (counts.get(object.floorId) ?? 0) + 1);
    return counts;
  }, [project.objects]);
  const stopCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const connection of project.connections) {
      for (const stop of connection.stops) counts.set(stop.floorId, (counts.get(stop.floorId) ?? 0) + 1);
    }
    return counts;
  }, [project.connections]);

  const active = floors.find((f) => f.id === activeFloorId);
  const hasRoof = floors.some((f) => f.kind === 'roof');
  const canDelete = floors.length > 1;

  const requestDelete = (floor: Floor) => {
    if (!canDelete) return;
    const affected = (objectCounts.get(floor.id) ?? 0) + (stopCounts.get(floor.id) ?? 0);
    if (affected > 0) setPendingDelete(floor);
    else removeFloor(floor.id);
  };

  const commitRename = (floor: Floor, value: string) => {
    setRenamingId(null);
    const name = value.trim();
    if (name && name !== floor.name) renameFloor(floor.id, name);
  };

  const onRenameKey = (floor: Floor, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') commitRename(floor, e.currentTarget.value);
    if (e.key === 'Escape') setRenamingId(null);
  };

  return (
    <PanelSection
      title={t('floors.title')}
      icon="layers"
      className={className}
      actions={
        <div className="flex items-center gap-0.5">
          <IconButton
            icon="pencil"
            label={t('floors.rename')}
            disabled={!active}
            onClick={() => active && setRenamingId(active.id)}
          />
          <IconButton
            icon="copy"
            label={t('floors.duplicate')}
            disabled={!active || active.kind === 'roof'}
            onClick={() => active && duplicateFloor(active.id, (name) => t('floors.copyName', { name }))}
          />
          <IconButton
            icon="trash"
            label={t('floors.delete')}
            disabled={!active || !canDelete}
            onClick={() => active && requestDelete(active)}
          />
        </div>
      }
    >
      <div className="flex h-full flex-col">
        <ul aria-label={t('floors.title')} className="min-h-0 flex-1 overflow-auto py-1">
          {floors.map((floor) => {
            const isActive = floor.id === activeFloorId;
            const category = floorCategory(floor);
            const count = objectCounts.get(floor.id) ?? 0;
            return (
              <li key={floor.id} className="mx-1">
                {renamingId === floor.id ? (
                  <input
                    autoFocus
                    aria-label={t('floors.nameLabel')}
                    defaultValue={floor.name}
                    onFocus={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => onRenameKey(floor, e)}
                    onBlur={(e) => commitRename(floor, e.currentTarget.value)}
                    className="h-7 w-full rounded-md border border-accent bg-app px-2 text-xs text-fg outline-none"
                  />
                ) : (
                  <button
                    type="button"
                    aria-label={floor.name}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => setActiveFloor(floor.id)}
                    onDoubleClick={() => setRenamingId(floor.id)}
                    title={t('floors.renameHint')}
                    className={[
                      'flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs',
                      isActive ? 'bg-accent-soft text-fg' : 'text-fg-muted hover:bg-panel-raised hover:text-fg',
                    ].join(' ')}
                  >
                    <span
                      className={`w-11 shrink-0 rounded border px-1 text-center text-[10px] leading-4 ${CATEGORY_STYLE[category]}`}
                    >
                      {t(`floors.category.${category}`)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{floor.name}</span>
                    <span
                      className="font-mono text-[11px] text-fg-subtle tabular-nums"
                      title={t('floors.objectCount', { n: count })}
                    >
                      {count}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>

        <div className="flex shrink-0 gap-1 border-t border-line p-1.5">
          {ADD_BUTTONS.map(({ position, key }) => (
            <button
              key={position}
              type="button"
              disabled={position === 'roof' && hasRoof}
              onClick={() => addFloor(position)}
              className="flex h-7 flex-1 items-center justify-center gap-1 rounded-md text-[11px] text-fg-muted enabled:hover:bg-panel-raised enabled:hover:text-fg disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Icon name="plus" size={12} />
              {t(key)}
            </button>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        danger
        title={t('floors.deleteTitle')}
        message={t('floors.deleteMessage', {
          name: pendingDelete?.name ?? '',
          n: pendingDelete ? (objectCounts.get(pendingDelete.id) ?? 0) : 0,
          m: pendingDelete ? (stopCounts.get(pendingDelete.id) ?? 0) : 0,
        })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          if (pendingDelete) removeFloor(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </PanelSection>
  );
}
