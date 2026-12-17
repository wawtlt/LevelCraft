import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldRow, SelectField, SwatchField, TextAreaField, TextField } from '@/components/ui/Fields';
import { Icon } from '@/components/ui/Icon';
import { ROUTE_KIND_DEFAULTS, routeArea, routeLength } from '@/core/model/routes';
import { LINE_STYLES, ROUTE_KINDS, type Route } from '@/core/model/schema';
import { useProjectStore } from '@/stores/projectStore';
import { formatArea, formatLength, formatTravel } from './units';

/** Route colors: the kind defaults first, then a few more. */
const ROUTE_COLORS = [...ROUTE_KINDS.map((k) => ROUTE_KIND_DEFAULTS[k].color), '#4c8dff', '#38bdf8', '#f97316', '#e4e7ec'];

export function SmallButton({
  icon,
  label,
  onClick,
  testId,
  disabled,
  title,
}: {
  icon: 'swap' | 'route' | 'mirror';
  label: string;
  onClick: () => void;
  testId?: string;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="flex h-7 items-center justify-center gap-1.5 rounded-md border border-line px-2 text-xs text-fg-muted enabled:hover:border-line-strong enabled:hover:text-fg disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Icon name={icon} size={13} />
      {label}
    </button>
  );
}

/** Properties of a selected route: name, kind, look, measurements; reverse / delete. */
export function RouteProperties({
  route,
  section,
  danger,
  extra,
}: {
  route: Route;
  section: (title: string, children: ReactNode) => ReactNode;
  danger: (label: string, onClick: () => void) => ReactNode;
  extra?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const units = useProjectStore((s) => s.project.units);
  const store = useProjectStore.getState;
  const update = (patch: Parameters<ReturnType<typeof store>['updateRoute']>[1]) => store().updateRoute(route.id, patch);
  const length = routeLength(route);
  const area = routeArea(route);
  const travel = formatTravel(length, units, t, i18n.language);

  return (
    <>
      {section(
        t('properties.route'),
        <>
          <FieldRow label={t('properties.name')}>
            <TextField label={t('properties.name')} testId="prop-name" value={route.name} allowEmpty onCommit={(name) => update({ name })} />
          </FieldRow>
          <FieldRow label={t('properties.routeKind')}>
            <SelectField
              label={t('properties.routeKind')}
              testId="prop-route-kind"
              value={route.kind}
              options={ROUTE_KINDS.map((kind) => ({ value: kind, label: t(`routeKinds.${kind}`) }))}
              onChange={(kind) => store().changeRouteKind(route.id, kind)}
            />
          </FieldRow>
          <dl data-testid="prop-route-measures" className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            <dt className="text-fg-muted">{route.closed ? t('properties.routeLap') : t('properties.routeLength')}</dt>
            <dd data-testid="prop-route-length" className="font-mono text-fg tabular-nums">
              {formatLength(length, units, t, i18n.language)}
            </dd>
            {area !== null && (
              <>
                <dt className="text-fg-muted">{t('properties.routeArea')}</dt>
                <dd className="font-mono text-fg tabular-nums">{formatArea(area, units, t, i18n.language)}</dd>
              </>
            )}
            {travel && (
              <>
                <dt className="text-fg-muted">{t('properties.routeTravel')}</dt>
                <dd data-testid="prop-route-travel" className="font-mono text-fg tabular-nums">
                  {travel}
                </dd>
              </>
            )}
            <dt className="text-fg-muted">{t('properties.routePoints')}</dt>
            <dd className="font-mono text-fg tabular-nums">{route.points.length}</dd>
          </dl>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              data-testid="prop-route-closed"
              checked={route.closed}
              disabled={route.points.length < 3 && !route.closed}
              onChange={(e) => update({ closed: e.target.checked })}
              className="accent-accent"
            />
            {t('properties.routeClosed')}
          </label>
          <p className="text-[11px] leading-relaxed text-fg-subtle">{t('properties.routeHint')}</p>
          <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
            {t('properties.linkDescription')}
            <TextAreaField
              label={t('properties.linkDescription')}
              testId="prop-route-description"
              rows={3}
              value={route.description}
              onCommit={(description) => update({ description })}
            />
          </label>
        </>,
      )}
      {section(
        t('properties.linkStyle'),
        <>
          <SwatchField label={t('properties.noteColor')} value={route.color} colors={ROUTE_COLORS} onCommit={(color) => update({ color })} />
          <FieldRow label={t('properties.linkStyle')}>
            <SelectField
              label={t('properties.linkStyle')}
              testId="prop-route-style"
              value={route.style}
              options={LINE_STYLES.map((style) => ({ value: style, label: t(`lineStyles.${style}`) }))}
              onChange={(style) => update({ style })}
            />
          </FieldRow>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              data-testid="prop-route-arrow"
              checked={route.arrow}
              onChange={(e) => update({ arrow: e.target.checked })}
              className="accent-accent"
            />
            {t('properties.linkArrow')}
          </label>
        </>,
      )}
      <div className="flex flex-col gap-2 px-3 py-3">
        <SmallButton icon="swap" label={t('properties.routeReverse')} onClick={() => store().reverseRoute(route.id)} />
        {extra}
        {danger(t('properties.deleteRoute'), () => store().removeItems({ objectIds: [], stops: [], routeIds: [route.id] }))}
      </div>
    </>
  );
}
