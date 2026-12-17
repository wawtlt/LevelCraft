import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui/IconButton';
import { objectsOnFloor } from '@/core/model/project';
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
      aria-label={`${t('floors.title')} / ${t('objects.title')}`}
      className="flex w-64 shrink-0 flex-col border-r border-line bg-panel"
    >
      <PanelSection
        title={t('floors.title')}
        icon="layers"
        className="h-2/5 border-b border-line"
        actions={<IconButton icon="plus" label={t('floors.add')} notImplemented />}
      >
        {project.floors.length === 0 ? (
          <EmptyState>{t('floors.empty')}</EmptyState>
        ) : (
          <ul aria-label={t('floors.title')} className="py-1">
            {project.floors.map((floor) => {
              const active = floor.id === activeFloorId;
              return (
                <li
                  key={floor.id}
                  aria-current={active ? 'true' : undefined}
                  className={[
                    'mx-1 flex h-7 items-center rounded-md px-2 text-xs',
                    active ? 'bg-accent-soft text-fg' : 'text-fg-muted',
                  ].join(' ')}
                >
                  {floor.name}
                </li>
              );
            })}
          </ul>
        )}
      </PanelSection>

      <PanelSection title={t('objects.title')} icon="objects" className="flex-1">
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
    </aside>
  );
}
