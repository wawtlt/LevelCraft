import { useTranslation } from 'react-i18next';
import { FieldRow } from '@/components/ui/Fields';
import { IconButton } from '@/components/ui/IconButton';
import { noteIdsOf, routeIdsOf, type ItemRefs } from '@/core/model/edit';
import { layerIdOf } from '@/core/model/layers';
import { useProjectStore } from '@/stores/projectStore';
import { useLayerName } from './LayersPanel';

const MIXED = '';

/**
 * Layer of the selected objects, notes and routes ("—" when they are on different layers).
 * Moving them onto a hidden or locked layer drops them from the selection.
 */
export function ItemsLayerPicker({ items }: { items: ItemRefs }) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const layerName = useLayerName();
  const objectIds = new Set(items.objectIds);
  const noteIds = new Set(noteIdsOf(items));
  const routeIds = new Set(routeIdsOf(items));
  const layered = [
    ...project.objects.filter((o) => objectIds.has(o.id)),
    ...project.notes.filter((n) => noteIds.has(n.id)),
    ...project.routes.filter((r) => routeIds.has(r.id)),
  ];
  if (layered.length === 0) return null;
  const layerIds = new Set(layered.map((item) => layerIdOf(project, item)));
  const value = layerIds.size === 1 ? [...layerIds][0]! : MIXED;
  return (
    <FieldRow label={t('properties.layer')}>
      <select
        aria-label={t('properties.layer')}
        data-testid="prop-layer"
        value={value}
        onChange={(e) => {
          if (e.target.value !== MIXED) useProjectStore.getState().setItemsLayer(items, e.target.value);
        }}
        className="h-7 w-full min-w-0 rounded-md border border-line bg-app px-1.5 text-xs text-fg outline-none focus:border-accent"
      >
        {value === MIXED && <option value={MIXED}>—</option>}
        {[...project.layers].reverse().map((layer) => (
          <option key={layer.id} value={layer.id}>
            {layerName(layer)}
            {layer.locked ? ' 🔒' : ''}
            {layer.visible ? '' : ` (${t('properties.layerHidden')})`}
          </option>
        ))}
      </select>
    </FieldRow>
  );
}

/** Front / forward / backward / back within the objects' floor and layer. */
export function DrawOrderButtons({ objectIds }: { objectIds: readonly string[] }) {
  const { t } = useTranslation();
  const reorder = (move: 'front' | 'forward' | 'backward' | 'back') => useProjectStore.getState().reorderObjects(objectIds, move);
  return (
    <FieldRow label={t('properties.order')}>
      <div className="flex items-center gap-0.5" data-testid="draw-order">
        <IconButton icon="toBack" label={t('properties.orderBack')} onClick={() => reorder('back')} />
        <IconButton icon="arrowDown" label={t('properties.orderBackward')} onClick={() => reorder('backward')} />
        <IconButton icon="arrowUp" label={t('properties.orderForward')} onClick={() => reorder('forward')} />
        <IconButton icon="toFront" label={t('properties.orderFront')} onClick={() => reorder('front')} />
      </div>
    </FieldRow>
  );
}
