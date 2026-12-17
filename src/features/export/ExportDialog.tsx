import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogButton, Modal } from '@/components/ui/Modal';
import { floorsTopDown } from '@/core/model/floors';
import { serializeProject } from '@/core/model/serialization';
import { downloadBlob, downloadText, svgToPng } from '@/lib/download';
import { useProjectStore } from '@/stores/projectStore';
import { exportFileName, exportPixelSize, projectExportBounds, renderFloorSvg } from './svg';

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
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const bounds = useMemo(() => projectExportBounds(project), [project]);
  const size = exportPixelSize(bounds);
  const activeFloor = project.floors.find((f) => f.id === activeFloorId);
  const untitled = t('project.untitled');

  const run = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (format === 'json') {
        downloadText(serializeProject(project), `${exportFileName(project.name, null, untitled)}.json`, 'application/json');
      } else {
        const floors = scope === 'all' ? floorsTopDown(project.floors) : project.floors.filter((f) => f.id === activeFloorId);
        for (const [i, floor] of floors.entries()) {
          if (i > 0) await new Promise((resolve) => setTimeout(resolve, DOWNLOAD_GAP_MS));
          const title = `${project.name || untitled} — ${floor.name}`;
          const svg = renderFloorSvg(project, { floorId: floor.id, bounds, grid, title });
          const base = exportFileName(project.name, floor.name, untitled);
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
          <DialogButton primary disabled={busy} onClick={() => void run()}>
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
