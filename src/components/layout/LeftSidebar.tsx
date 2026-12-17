import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { objectsOnFloor } from '@/core/model/project';
import { ConnectionsPanel } from '@/features/connections/ConnectionsPanel';
import { FloorsPanel } from '@/features/floors/FloorsPanel';
import { formatNumber } from '@/lib/format';
import { useProjectStore } from '@/stores/projectStore';
import { EmptyState, PanelSection } from './PanelSection';

export function LeftSidebar() {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const objects = useMemo(() => objectsOnFloor(project, activeFloorId), [project, activeFloorId]);

  return (
    <aside
      aria-label={`${t('floors.title')} / ${t('objects.title')} / ${t('connections.title')}`}
      className="flex w-64 shrink-0 flex-col border-r border-line bg-panel"
    >
      <FloorsPanel className="h-[40%] border-b border-line" />

      <PanelSection title={t('objects.title')} icon="objects" className="min-h-0 flex-1 border-b border-line">
        {objects.length === 0 ? (
          <EmptyState>{t('objects.empty')}</EmptyState>
        ) : (
          <ul aria-label={t('objects.title')} data-testid="object-list" className="py-1">
            {objects.map((object) => (
              <li key={object.id} className="mx-1 flex h-7 items-center gap-2 rounded-md px-2 text-xs text-fg-muted">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm border" style={{ borderColor: object.fill }} />
                <span className="min-w-0 flex-1 truncate text-fg">{object.name}</span>
                <span className="font-mono text-[11px] text-fg-subtle tabular-nums">
                  {formatNumber(object.width)} × {formatNumber(object.height)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </PanelSection>

      <ConnectionsPanel className="min-h-0 flex-1" />
    </aside>
  );
}
