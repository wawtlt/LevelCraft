import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/lib/format';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { useViewportStore } from './viewportStore';

export function CanvasStatusBar() {
  const { t } = useTranslation();
  const pointer = useViewportStore((s) => s.pointerWorld);
  const gridSize = useProjectStore((s) => s.project.grid.size);
  const floorName = useProjectStore((s) => s.project.floors.find((f) => f.id === s.activeFloorId)?.name ?? '');
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const units = useProjectStore((s) => s.project.units);
  const symmetryMode = useProjectStore((s) => s.project.symmetry.mode);

  return (
    <div
      data-testid="canvas-status"
      // @container: items adapt to the canvas width (narrow windows), never wrap.
      className="@container pointer-events-none absolute inset-x-0 bottom-0 flex h-6 items-center gap-4 overflow-hidden border-t border-line bg-panel/85 px-3 font-mono text-[11px] whitespace-nowrap text-fg-muted backdrop-blur-sm"
    >
      <span data-testid="pointer-position" className="shrink-0 tabular-nums @md:min-w-40">
        {pointer ? `X ${formatNumber(pointer.x, 2)}  Y ${formatNumber(pointer.y, 2)}` : 'X —  Y —'}
      </span>
      <span data-testid="active-floor" className="min-w-0 truncate text-fg">
        {t('status.floor', { name: floorName })}
      </span>
      <span className="flex-1" />
      <button
        type="button"
        data-testid="map-settings-button"
        title={t('mapSettings.open')}
        aria-label={t('mapSettings.open')}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => useUiStore.getState().setMapSettingsOpen(true)}
        className="pointer-events-auto -mx-1 shrink-0 rounded px-1 hover:bg-panel-raised hover:text-fg"
      >
        {t('mapSettings.status', { unit: units.name || t('units.mapUnit') })}
        {symmetryMode !== 'none' && (
          <span className="hidden @md:inline"> · {t('mapSettings.statusSymmetry', { mode: t(`mapSettings.modes.${symmetryMode}`) })}</span>
        )}
      </button>
      <span className="hidden shrink-0 @lg:inline">{t('status.grid', { size: formatNumber(gridSize) })}</span>
      <span className="hidden min-w-0 truncate @sm:inline">{snapToGrid ? t('status.snapOn') : t('status.snapOff')}</span>
    </div>
  );
}
