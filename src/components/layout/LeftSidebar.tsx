import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { objectsOnFloor } from '@/core/model/project';
import { ConnectionsPanel } from '@/features/connections/ConnectionsPanel';
import { FloorsPanel } from '@/features/floors/FloorsPanel';
import { LayersPanel, LayerStateMark } from '@/features/layers/LayersPanel';
import { layerIdOf } from '@/core/model/layers';
import { NotesList } from '@/features/notes/NotesList';
import { Icon } from '@/components/ui/Icon';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { formatNumber } from '@/lib/format';
import { useProjectStore } from '@/stores/projectStore';
import { EmptyState } from './PanelSection';

export function LeftSidebar() {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const selection = useSelectionStore((s) => s.selection);
  const objects = useMemo(() => objectsOnFloor(project, activeFloorId), [project, activeFloorId]);
  const noteCount = project.notes.filter((n) => n.floorId === activeFloorId).length;
  const [tab, setTab] = useState<'objects' | 'notes' | 'layers'>('objects');
  const layerById = useMemo(() => new Map(project.layers.map((l) => [l.id, l])), [project.layers]);

  return (
    <aside
      aria-label={`${t('floors.title')} / ${t('objects.title')} / ${t('notes.title')} / ${t('layers.title')} / ${t('connections.title')}`}
      className="flex w-56 shrink-0 flex-col xl:w-64 border-r border-line bg-panel"
    >
      <FloorsPanel className="h-[40%] border-b border-line" />

      <section className="flex min-h-0 flex-1 flex-col border-b border-line">
        {/* Objects, notes and layers share one section: tabs keep the sidebar from getting crowded. */}
        <div
          role="tablist"
          aria-label={`${t('objects.title')} / ${t('notes.title')} / ${t('layers.title')}`}
          className="flex h-9 shrink-0 items-center gap-0.5 border-b border-line px-1"
        >
          {(
            [
              ['objects', 'objects', t('objects.title'), objects.length],
              ['notes', 'note', t('notes.title'), noteCount],
              ['layers', 'layers', t('layers.title'), project.layers.length],
            ] as const
          ).map(([id, icon, label, n]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              data-testid={`tab-${id}`}
              onClick={() => setTab(id)}
              title={label}
              className="flex h-7 min-w-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-semibold tracking-wide text-fg-subtle uppercase aria-selected:bg-panel-raised aria-selected:text-fg"
            >
              <Icon name={icon} size={14} className="shrink-0" />
              {/* Only the open tab shows its name, so three tabs fit the narrow sidebar. */}
              {tab === id ? <span className="min-w-0 truncate">{label}</span> : <span className="sr-only">{label}</span>}
              <span className="font-mono font-normal tracking-normal text-fg-subtle">{n}</span>
            </button>
          ))}
        </div>
        <div role="tabpanel" className="min-h-0 flex-1 overflow-auto">
          {tab === 'layers' ? (
            <LayersPanel />
          ) : tab === 'notes' ? (
            <NotesList />
          ) : objects.length === 0 ? (
            <EmptyState>{t('objects.empty')}</EmptyState>
          ) : (
            <ul aria-label={t('objects.title')} data-testid="object-list" className="py-1">
              {objects.map((object) => {
                const selected = selection.objectIds.includes(object.id);
                const layer = layerById.get(layerIdOf(project, object));
                const editable = layer !== undefined && layer.visible && !layer.locked;
                return (
                  <li key={object.id} className="mx-1">
                    <button
                      type="button"
                      aria-label={object.name}
                      aria-pressed={selected}
                      disabled={!editable}
                      onClick={(e) => {
                        const store = useSelectionStore.getState();
                        if (e.shiftKey || e.ctrlKey || e.metaKey) store.toggleObject(object.id);
                        else store.select({ objectIds: [object.id], stops: [] });
                      }}
                      className={[
                        'flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs text-fg-muted disabled:opacity-50',
                        selected ? 'bg-accent-soft' : 'enabled:hover:bg-panel-raised',
                      ].join(' ')}
                    >
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm border" style={{ borderColor: object.fill }} />
                      <span className="min-w-0 flex-1 truncate text-fg">{object.name}</span>
                      <LayerStateMark layer={layer} />
                      <span className="font-mono text-[11px] text-fg-subtle tabular-nums">
                        {formatNumber(object.width)} × {formatNumber(object.height)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <ConnectionsPanel className="min-h-0 flex-1" />
    </aside>
  );
}
