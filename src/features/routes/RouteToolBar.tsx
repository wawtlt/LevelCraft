import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { polylineLength } from '@/core/geometry/measure';
import { ROUTE_KIND_DEFAULTS } from '@/core/model/routes';
import { ROUTE_KINDS } from '@/core/model/schema';
import type { Measurement, RouteDraft } from '@/features/canvas/useCanvasInteraction';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import type { MeasureResult } from './measureResult';
import { formatLength, formatTravel } from './units';

/** Floating bar over the canvas; pointer events stop here so clicks never reach the map. */
export function FloatingBar({ testId, children }: { testId: string; children: ReactNode }) {
  return (
    <div
      data-testid={testId}
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className="absolute inset-x-2 top-2 z-10 mx-auto flex w-fit max-w-[min(100%,36rem)] flex-col gap-1.5 rounded-lg border border-line-strong bg-panel-raised/95 p-1.5 shadow-xl backdrop-blur-sm"
    >
      {children}
    </div>
  );
}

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

/** Route tool: kind of the next route, how to draw it, and the length so far. */
export function RouteToolBar({ draft, onFinish, onCancel }: { draft: RouteDraft | null; onFinish: () => void; onCancel: () => void }) {
  const { t, i18n } = useTranslation();
  const routeKind = useUiStore((s) => s.routeKind);
  const setRouteKind = useUiStore((s) => s.setRouteKind);
  const units = useProjectStore((s) => s.project.units);
  const points = draft?.points ?? [];
  const length = polylineLength(points);
  const travel = formatTravel(length, units, t, i18n.language);
  return (
    <FloatingBar testId="route-toolbar">
      <div role="group" aria-label={t('routeTool.kind')} className="flex flex-wrap items-center gap-0.5">
        {ROUTE_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={routeKind === kind}
            onClick={() => setRouteKind(kind)}
            className={[
              'flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px]',
              routeKind === kind ? 'bg-accent-soft text-fg' : 'text-fg-muted hover:bg-panel hover:text-fg',
            ].join(' ')}
          >
            <span className="h-1 w-4 rounded-full" style={{ backgroundColor: ROUTE_KIND_DEFAULTS[kind].color }} aria-hidden="true" />
            {t(`routeKinds.${kind}`)}
          </button>
        ))}
      </div>
      <div data-testid="route-step" className="flex flex-wrap items-center gap-1.5 px-1 text-[11px] text-fg-muted">
        {points.length === 0 ? (
          <span>{t('routeTool.stepStart')}</span>
        ) : (
          <>
            <span>{t('routeTool.stepMore', { n: points.length })}</span>
            <span className="font-mono text-fg tabular-nums">
              {formatLength(length, units, t, i18n.language)}
              {travel && ` · ${travel}`}
            </span>
            {points.length >= 2 && (
              <Chip primary onClick={onFinish}>
                {t('routeTool.done')}
              </Chip>
            )}
            <Chip onClick={onCancel}>{t('common.cancel')}</Chip>
          </>
        )}
      </div>
    </FloatingBar>
  );
}

/** Measure tool: distance, offsets, travel time and the sight-line result. */
export function MeasureToolBar({ measurement, result }: { measurement: Measurement | null; result: MeasureResult | null }) {
  const { t, i18n } = useTranslation();
  const units = useProjectStore((s) => s.project.units);
  const fmt = (n: number) => formatLength(n, units, t, i18n.language);
  let sight: ReactNode = null;
  if (result) {
    if (!result.sight) sight = <span>{t('measureTool.noBlockers')}</span>;
    else if (result.sight.clear) sight = <span className="text-emerald-300">{t('measureTool.sightClear')}</span>;
    else sight = <span className="text-red-300">{t('measureTool.sightBlocked', { name: result.sight.blocker?.name ?? '' })}</span>;
  }
  const travel = result ? formatTravel(result.length, units, t, i18n.language) : null;
  return (
    <FloatingBar testId="measure-toolbar">
      <div data-testid="measure-readout" aria-live="polite" className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-[11px] text-fg-muted">
        {measurement && result ? (
          <>
            <span className="font-mono text-sm text-fg tabular-nums">{fmt(result.length)}</span>
            <span className="font-mono tabular-nums">
              Δx {fmt(result.dx)} · Δy {fmt(result.dy)}
            </span>
            {travel && <span>{t('measureTool.travel', { time: travel })}</span>}
            {sight}
          </>
        ) : (
          <span>{t('measureTool.hint')}</span>
        )}
      </div>
    </FloatingBar>
  );
}
