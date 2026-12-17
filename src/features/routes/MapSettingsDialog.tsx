import { useTranslation } from 'react-i18next';
import { FieldRow, NumberField, SelectField, TextField } from '@/components/ui/Fields';
import { DialogButton, Modal } from '@/components/ui/Modal';
import { clean, rectBounds } from '@/core/geometry/transform';
import { SYMMETRY_MODES } from '@/core/model/schema';
import { unmatchedObjects } from '@/core/model/symmetry';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';

function Heading({ children }: { children: string }) {
  return <h3 className="text-[11px] font-semibold tracking-wide text-fg-subtle uppercase">{children}</h3>;
}

/** Units (names, scale, travel speed) and the map's symmetry axis. Changes apply immediately. */
export function MapSettingsDialog() {
  const { t } = useTranslation();
  const open = useUiStore((s) => s.mapSettingsOpen);
  const setOpen = useUiStore((s) => s.setMapSettingsOpen);
  const symmetryCheck = useUiStore((s) => s.symmetryCheck);
  const setSymmetryCheck = useUiStore((s) => s.setSymmetryCheck);
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const { units, symmetry } = project;
  const store = useProjectStore.getState;
  const onFloor = project.objects.filter((o) => o.floorId === activeFloorId);
  const unmatched = symmetry.mode === 'none' ? 0 : unmatchedObjects(project, activeFloorId).length;

  const centerOnObjects = () => {
    if (onFloor.length === 0) return;
    const bounds = onFloor.map(rectBounds);
    const minX = Math.min(...bounds.map((b) => b.minX));
    const maxX = Math.max(...bounds.map((b) => b.maxX));
    const minY = Math.min(...bounds.map((b) => b.minY));
    const maxY = Math.max(...bounds.map((b) => b.maxY));
    store().setSymmetry({ x: clean((minX + maxX) / 2), y: clean((minY + maxY) / 2) });
  };

  return (
    <Modal
      open={open}
      title={t('mapSettings.title')}
      onClose={() => setOpen(false)}
      footer={
        <DialogButton primary onClick={() => setOpen(false)}>
          {t('typeEditor.done')}
        </DialogButton>
      }
    >
      <div data-testid="map-settings" className="flex flex-col gap-4">
        <section className="flex flex-col gap-2">
          <Heading>{t('mapSettings.unitsHeading')}</Heading>
          <p className="text-[11px] leading-relaxed text-fg-subtle">{t('mapSettings.unitsHint')}</p>
          <FieldRow label={t('mapSettings.unitName')}>
            <TextField
              label={t('mapSettings.unitName')}
              testId="units-name"
              value={units.name}
              allowEmpty
              placeholder={t('mapSettings.unitNamePlaceholder')}
              onCommit={(name) => store().setUnits({ name: name.slice(0, 16) })}
            />
          </FieldRow>
          <FieldRow label={t('mapSettings.scale')}>
            <NumberField label={units.name || t('units.mapUnit')} testId="units-scale" value={units.scale} onCommit={(scale) => store().setUnits({ scale })} />
          </FieldRow>
          <FieldRow label={t('mapSettings.speed')}>
            <NumberField label={`${units.name || t('units.mapUnit')}/s`} testId="units-speed" value={units.speed} onCommit={(speed) => store().setUnits({ speed })} />
          </FieldRow>
          <p className="text-[11px] text-fg-subtle">{t('mapSettings.speedHint')}</p>
        </section>

        <section className="flex flex-col gap-2">
          <Heading>{t('mapSettings.symmetryHeading')}</Heading>
          <p className="text-[11px] leading-relaxed text-fg-subtle">{t('mapSettings.symmetryHint')}</p>
          <FieldRow label={t('mapSettings.mode')}>
            <SelectField
              label={t('mapSettings.mode')}
              testId="symmetry-mode"
              value={symmetry.mode}
              options={SYMMETRY_MODES.map((mode) => ({ value: mode, label: t(`mapSettings.modes.${mode}`) }))}
              onChange={(mode) => store().setSymmetry({ mode })}
            />
          </FieldRow>
          {symmetry.mode !== 'none' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {symmetry.mode !== 'horizontal' && (
                  <NumberField label={t('mapSettings.axisX')} testId="symmetry-x" value={symmetry.x} onCommit={(x) => store().setSymmetry({ x })} />
                )}
                {symmetry.mode !== 'vertical' && (
                  <NumberField label={t('mapSettings.axisY')} testId="symmetry-y" value={symmetry.y} onCommit={(y) => store().setSymmetry({ y })} />
                )}
              </div>
              <button
                type="button"
                onClick={centerOnObjects}
                disabled={onFloor.length === 0}
                className="h-7 rounded-md border border-line px-2 text-xs text-fg-muted enabled:hover:border-line-strong enabled:hover:text-fg disabled:opacity-40"
              >
                {t('mapSettings.center')}
              </button>
              <label className="flex items-center gap-2 text-xs text-fg-muted">
                <input
                  type="checkbox"
                  data-testid="symmetry-check"
                  checked={symmetryCheck}
                  onChange={(e) => setSymmetryCheck(e.target.checked)}
                  className="accent-accent"
                />
                {t('mapSettings.check')}
              </label>
              <p data-testid="symmetry-result" className={`text-[11px] ${unmatched > 0 ? 'text-orange-300' : 'text-emerald-300'}`}>
                {unmatched > 0 ? t('mapSettings.unmatched', { n: unmatched }) : t('mapSettings.allMatched')}
              </p>
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}
