import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { allowedNextFloors, CONNECTION_KINDS, CONNECTION_RULES } from '@/core/model/connectionRules';
import { floorsTopDown } from '@/core/model/floors';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { CONNECTION_STYLE } from './connectionStyle';
import { useConnectionToolStore } from './connectionToolStore';

function Chip({ onClick, children, primary }: { onClick: () => void; children: ReactNode; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'h-6 rounded-md px-2 text-[11px]',
        primary ? 'bg-accent font-medium text-white hover:brightness-110' : 'border border-line-strong text-fg hover:bg-panel',
      ].join(' ')}
    >
      {children}
    </button>
  );
}

/**
 * Options and step-by-step guidance for the connection tool, floating over the canvas.
 * Pointer events stop here so clicks on the bar never reach the canvas.
 */
export function ConnectionToolBar() {
  const { t } = useTranslation();
  const activeTool = useUiStore((s) => s.activeTool);
  const project = useProjectStore((s) => s.project);
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const { kind, oneWay, draft, setKind, setOneWay, chooseFloor, finish } = useConnectionToolStore();

  const active = activeTool === 'connect';

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useConnectionToolStore.getState().finish();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active]);

  if (!active) return null;

  const floorName = (id: string | null) => project.floors.find((f) => f.id === id)?.name ?? '';
  const currentKind = draft?.kind ?? kind;
  const startOptions = allowedNextFloors(project.floors, currentKind, [{ floorId: activeFloorId, x: 0, y: 0 }]);
  const nextOptions = draft ? floorsTopDown(allowedNextFloors(project.floors, draft.kind, draft.stops)) : [];

  let step: ReactNode;
  if (!draft) {
    step =
      startOptions.length === 0 ? (
        <span className="text-amber-300">{t('connectTool.noDestination')}</span>
      ) : (
        <span>{t('connectTool.stepStart', { floor: floorName(activeFloorId) })}</span>
      );
  } else if (draft.targetFloorId === null) {
    step = (
      <>
        <span>{draft.connectionId ? t('connectTool.stepMore') : t('connectTool.stepFloor')}</span>
        {nextOptions.map((floor) => (
          <Chip key={floor.id} onClick={() => chooseFloor(floor.id)}>
            {floor.name}
          </Chip>
        ))}
        {draft.connectionId ? (
          <Chip primary onClick={finish}>
            {t('connectTool.done')}
          </Chip>
        ) : (
          <Chip onClick={finish}>{t('common.cancel')}</Chip>
        )}
      </>
    );
  } else {
    step = (
      <>
        <span>{t('connectTool.stepEnd', { floor: floorName(draft.targetFloorId) })}</span>
        <Chip onClick={finish}>{draft.connectionId ? t('connectTool.done') : t('common.cancel')}</Chip>
      </>
    );
  }

  return (
    <div
      data-testid="connection-toolbar"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute inset-x-2 top-2 z-10 mx-auto flex w-fit max-w-full flex-col gap-1.5 rounded-lg border border-line-strong bg-panel-raised/95 p-1.5 shadow-xl backdrop-blur-sm"
    >
      <div role="group" aria-label={t('connectTool.kind')} className="flex flex-wrap items-center gap-0.5">
        {CONNECTION_KINDS.map((k) => {
          const style = CONNECTION_STYLE[k];
          const selected = currentKind === k;
          return (
            <button
              key={k}
              type="button"
              aria-pressed={selected}
              disabled={draft !== null && !selected}
              onClick={() => setKind(k)}
              className={[
                'flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] disabled:opacity-35',
                selected ? 'bg-accent-soft text-fg' : 'text-fg-muted enabled:hover:bg-panel enabled:hover:text-fg',
              ].join(' ')}
            >
              <span
                className="grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold text-app"
                style={{ backgroundColor: style.color }}
                aria-hidden="true"
              >
                {style.glyph}
              </span>
              {t(`connectionKinds.${k}`)}
            </button>
          );
        })}
        {CONNECTION_RULES[currentKind].direction === 'either' && (
          <label className="ml-1 flex items-center gap-1 px-1 text-[11px] text-fg-muted">
            <input
              type="checkbox"
              checked={oneWay}
              disabled={draft !== null}
              onChange={(e) => setOneWay(e.target.checked)}
              className="accent-accent"
            />
            {t('connectTool.oneWay')}
          </label>
        )}
      </div>
      <div data-testid="connection-step" className="flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-fg-muted">
        {step}
      </div>
    </div>
  );
}
