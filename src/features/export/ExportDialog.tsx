import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogButton, Modal } from '@/components/ui/Modal';
import { floorsTopDown } from '@/core/model/floors';
import { serializeProjectFile } from '@/core/model/serialization';
import { blobDataUrls } from '@/features/assets/imageStore';
import { downloadBlob, downloadText, svgToPng } from '@/lib/download';
import { filterLayers, visibleLayerIds } from '@/core/model/layers';
import { useLayerName } from '@/features/layers/LayersPanel';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore, VIEW_MODES, type ViewMode } from '@/stores/uiStore';
import { exportFileName, exportPixelSize, floorImageBlobIds, projectExportBounds, renderFloorSvg } from './svg';

const VIEW_LABEL = {
  shapes: 'exportDialog.viewShapes',
  pixel: 'exportDialog.viewPixel',
  combined: 'exportDialog.viewCombined',
} as const satisfies Record<ViewMode, string>;

type Format = 'png' | 'svg' | 'json';
type FloorScope = 'current' | 'all';

const SCALES = [1, 2, 4] as const;
/** Pause between files so browsers accept several downloads in a row. */
const DOWNLOAD_GAP_MS = 250;

function Choice({ name, checked, onChange, children }: { name: string; checked: boolean; onChange: () => void; children: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 py-0.5 text-xs text-fg">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="accent-accent" />
      {children}
    </label>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="mb-3">
      <legend className="mb-1 text-[11px] font-semibold tracking-wide text-fg-subtle uppercase">{label}</legend>
      {children}
    </fieldset>
  );
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const [format, setFormat] = useState<Format>('png');
  const [scope, setScope] = useState<FloorScope>('current');
  const [scale, setScale] = useState<(typeof SCALES)[number]>(2);
  const [grid, setGrid] = useState(true);
  // Starts with the canvas's view mode each time the dialog opens.
  const [view, setView] = useState<ViewMode>(() => useUiStore.getState().viewMode);
  const hasAnnotations = project.notes.length + project.links.length > 0;
  const [annotations, setAnnotations] = useState(true);
  useEffect(() => {
    if (!open) return;
    setView(useUiStore.getState().viewMode);
    setAnnotations(useUiStore.getState().annotations !== 'hide');
  }, [open]);
  const withAnnotations = hasAnnotations && annotations;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Layers to include: the shown ones each time the dialog opens.
  const layerName = useLayerName();
  const [layerIds, setLayerIds] = useState<ReadonlySet<string>>(new Set());
  const [perLayer, setPerLayer] = useState(false);
  useEffect(() => {
    if (open) setLayerIds(visibleLayerIds(useProjectStore.getState().project));
  }, [open]);
  const chosenLayers = project.layers.filter((l) => layerIds.has(l.id));
  const toggleLayer = (id: string, on: boolean) =>
    setLayerIds((ids) => {
      const next = new Set(ids);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const bounds = useMemo(() => projectExportBounds(project, undefined, { notes: withAnnotations }), [project, withAnnotations]);
  const size = exportPixelSize(bounds);
  const activeFloor = project.floors.find((f) => f.id === activeFloorId);
  const untitled = t('project.untitled');

  const run = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (format === 'json') {
        const images = await blobDataUrls(project.assets.map((a) => a.blobId));
        downloadText(serializeProjectFile(project, images), `${exportFileName(project.name, null, untitled)}.json`, 'application/json');
      } else {
        const floors = scope === 'all' ? floorsTopDown(project.floors) : project.floors.filter((f) => f.id === activeFloorId);
        // One picture per floor, or per floor and layer; every file shares the same frame.
        const parts =
          perLayer && project.layers.length > 1
            ? floors.flatMap((floor) => [...chosenLayers].reverse().map((layer) => ({ floor, layers: [layer] })))
            : floors.map((floor) => ({ floor, layers: chosenLayers }));
        for (const [i, { floor, layers }] of parts.entries()) {
          if (i > 0) await new Promise((resolve) => setTimeout(resolve, DOWNLOAD_GAP_MS));
          const part = perLayer && project.layers.length > 1 ? `${floor.name} ${layerName(layers[0]!)}` : floor.name;
          const title = `${project.name || untitled} — ${part}`;
          const shown = filterLayers(project, new Set(layers.map((l) => l.id)));
          const images = view === 'shapes' ? {} : await blobDataUrls(floorImageBlobIds(shown, floor.id));
          const svg = renderFloorSvg(shown, {
            floorId: floor.id,
            bounds,
            grid,
            title,
            view,
            images,
            annotations: withAnnotations,
            linkTypeLabel: (link) => t(`linkTypes.${link.type}`),
          });
          const base = exportFileName(project.name, part, untitled);
          if (format === 'svg') downloadText(svg, `${base}.svg`, 'image/svg+xml');
          else downloadBlob(await svgToPng(svg, size.width, size.height, scale), `${base}.png`);
        }
      }
      onClose();
    } catch (error) {
      console.error('Export failed', error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={t('exportDialog.title')}
      onClose={onClose}
      width="w-96"
      footer={
        <>
          <DialogButton onClick={onClose}>{t('common.cancel')}</DialogButton>
          <DialogButton primary disabled={busy || (format !== 'json' && chosenLayers.length === 0)} onClick={() => void run()}>
            {t('exportDialog.export')}
          </DialogButton>
        </>
      }
    >
      <Group label={t('exportDialog.format')}>
        <Choice name="format" checked={format === 'png'} onChange={() => setFormat('png')}>
          {t('exportDialog.png')}
        </Choice>
        <Choice name="format" checked={format === 'svg'} onChange={() => setFormat('svg')}>
          {t('exportDialog.svg')}
        </Choice>
        <Choice name="format" checked={format === 'json'} onChange={() => setFormat('json')}>
          {t('exportDialog.json')}
        </Choice>
      </Group>

      {format === 'json' ? (
        <p className="text-xs leading-relaxed text-fg-muted">{t('exportDialog.jsonHint')}</p>
      ) : (
        <>
          <Group label={t('exportDialog.floors')}>
            <Choice name="scope" checked={scope === 'current'} onChange={() => setScope('current')}>
              {t('exportDialog.currentFloor', { name: activeFloor?.name ?? '' })}
            </Choice>
            <Choice name="scope" checked={scope === 'all'} onChange={() => setScope('all')}>
              {t('exportDialog.allFloors', { n: project.floors.length })}
            </Choice>
          </Group>
          {project.layers.length > 1 && (
            <Group label={t('exportDialog.layers')}>
              <div data-testid="export-layers" className="flex max-h-28 flex-col gap-1 overflow-auto">
                {[...project.layers].reverse().map((layer) => (
                  <label key={layer.id} className="flex items-center gap-2 text-xs text-fg">
                    <input
                      type="checkbox"
                      checked={layerIds.has(layer.id)}
                      onChange={(e) => toggleLayer(layer.id, e.target.checked)}
                      className="accent-accent"
                    />
                    <span className="truncate">{layerName(layer)}</span>
                  </label>
                ))}
              </div>
              <label className="mt-1 flex items-center gap-2 text-xs text-fg">
                <input type="checkbox" checked={perLayer} onChange={(e) => setPerLayer(e.target.checked)} className="accent-accent" />
                {t('exportDialog.perLayer')}
              </label>
            </Group>
          )}
          {project.assets.length > 0 && (
            <Group label={t('exportDialog.view')}>
              <div className="flex gap-3">
                {VIEW_MODES.map((mode) => (
                  <Choice key={mode} name="view" checked={view === mode} onChange={() => setView(mode)}>
                    {t(VIEW_LABEL[mode])}
                  </Choice>
                ))}
              </div>
            </Group>
          )}
          {format === 'png' && (
            <Group label={t('exportDialog.scale')}>
              <div className="flex gap-3">
                {SCALES.map((s) => (
                  <Choice key={s} name="scale" checked={scale === s} onChange={() => setScale(s)}>
                    {s}×
                  </Choice>
                ))}
              </div>
            </Group>
          )}
          {hasAnnotations && (
            <label className="mb-1.5 flex items-center gap-2 text-xs text-fg">
              <input
                type="checkbox"
                checked={annotations}
                onChange={(e) => setAnnotations(e.target.checked)}
                className="accent-accent"
              />
              {t('exportDialog.annotations')}
            </label>
          )}
          <label className="mb-3 flex items-center gap-2 text-xs text-fg">
            <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} className="accent-accent" />
            {t('exportDialog.grid')}
          </label>
          <p data-testid="export-size" className="font-mono text-[11px] text-fg-muted">
            {t('exportDialog.size', {
              w: format === 'png' ? size.width * scale : size.width,
              h: format === 'png' ? size.height * scale : size.height,
            })}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-fg-subtle">{t('exportDialog.frameHint')}</p>
        </>
      )}
      {failed && (
        <p role="alert" className="mt-2 text-xs text-red-400">
          {t('exportDialog.failed')}
        </p>
      )}
    </Modal>
  );
}
