import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, PanelSection } from '@/components/layout/PanelSection';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { IconButton } from '@/components/ui/IconButton';
import { allowedNextFloors, CONNECTION_RULES } from '@/core/model/connectionRules';
import type { Connection } from '@/core/model/schema';
import { useProjectStore } from '@/stores/projectStore';
import { CONNECTION_STYLE } from './connectionStyle';
import { useConnectionToolStore } from './connectionToolStore';
import { routeSummary } from './labels';

export function ConnectionsPanel({ className }: { className?: string }) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const highlightedId = useConnectionToolStore((s) => s.highlightedId);
  const [pendingDelete, setPendingDelete] = useState<Connection | null>(null);

  const floorNames = useMemo(() => new Map(project.floors.map((f) => [f.id, f.name])), [project.floors]);

  const focus = (connection: Connection) => {
    useConnectionToolStore.getState().setHighlighted(connection.id);
    if (!connection.stops.some((s) => s.floorId === activeFloorId)) {
      useProjectStore.getState().setActiveFloor(connection.stops[0]!.floorId);
    }
  };

  return (
    <PanelSection title={t('connections.title')} icon="link" className={className}>
      {project.connections.length === 0 ? (
        <EmptyState>{t('connections.empty')}</EmptyState>
      ) : (
        <ul aria-label={t('connections.title')} data-testid="connection-list" className="py-1">
          {project.connections.map((connection) => {
            const style = CONNECTION_STYLE[connection.kind];
            const canExtend =
              CONNECTION_RULES[connection.kind].multiStop &&
              allowedNextFloors(project.floors, connection.kind, connection.stops).length > 0;
            return (
              <li
                key={connection.id}
                className={[
                  'group mx-1 flex items-center gap-1 rounded-md pr-1',
                  connection.id === highlightedId ? 'bg-accent-soft' : 'hover:bg-panel-raised',
                ].join(' ')}
              >
                <button
                  type="button"
                  onClick={() => focus(connection)}
                  aria-label={connection.name}
                  className="flex min-w-0 flex-1 flex-col items-start px-2 py-1 text-left"
                >
                  <span className="flex w-full items-center gap-2 text-xs text-fg">
                    <span
                      className="grid h-4 w-4 shrink-0 place-items-center rounded-full text-[9px] font-bold text-app"
                      style={{ backgroundColor: style.color }}
                      aria-hidden="true"
                    >
                      {style.glyph}
                    </span>
                    <span className="truncate">{connection.name}</span>
                  </span>
                  <span data-testid="connection-route" className="pl-6 font-mono text-[11px] text-fg-subtle">
                    {routeSummary(connection, floorNames)}
                  </span>
                </button>
                {canExtend && (
                  <IconButton
                    icon="plus"
                    label={t('connections.addStop')}
                    onClick={() => useConnectionToolStore.getState().extendConnection(connection.id)}
                  />
                )}
                <IconButton icon="trash" label={t('connections.delete')} onClick={() => setPendingDelete(connection)} />
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        danger
        title={t('connections.delete')}
        message={t('connections.deleteMessage', { name: pendingDelete?.name ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => {
          if (pendingDelete) useProjectStore.getState().removeConnection(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </PanelSection>
  );
}
