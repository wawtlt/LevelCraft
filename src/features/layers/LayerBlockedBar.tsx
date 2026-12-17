import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { FloatingBar } from '@/features/routes/RouteToolBar';
import { useProjectStore } from '@/stores/projectStore';
import { useLayerName } from './LayersPanel';

/** The active layer (new items go there), and whether it is hidden or locked. */
export function useActiveLayer() {
  const layer = useProjectStore((s) => s.project.layers.find((l) => l.id === s.activeLayerId) ?? s.project.layers.at(-1)!);
  return { layer, blocked: !layer.visible || layer.locked };
}

/** Why something cannot be created right now ("" = it can). */
export function useCreateBlockedReason(): string {
  const { t } = useTranslation();
  const layerName = useLayerName();
  const { layer, blocked } = useActiveLayer();
  if (!blocked) return '';
  return t(layer.visible ? 'layers.blockedLocked' : 'layers.blockedHidden', { name: layerName(layer) });
}

/** Shown instead of a drawing tool's bar while the active layer is hidden or locked. */
export function LayerBlockedBar() {
  const { t } = useTranslation();
  const { layer } = useActiveLayer();
  const reason = useCreateBlockedReason();
  return (
    <FloatingBar testId="layer-blocked">
      <div role="status" className="flex flex-wrap items-center gap-2 px-1 text-xs text-amber-300">
        <Icon name={layer.visible ? 'lock' : 'eyeOff'} size={14} className="shrink-0" />
        <span className="min-w-0 flex-1">{reason}</span>
        <button
          type="button"
          onClick={() => useProjectStore.getState().updateLayer(layer.id, { visible: true, locked: false })}
          className="h-7 rounded-md border border-line-strong px-2 text-[11px] text-fg hover:bg-panel"
        >
          {t('layers.reveal')}
        </button>
      </div>
    </FloatingBar>
  );
}
