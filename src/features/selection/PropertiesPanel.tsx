import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ColorField, FieldRow, NumberField, TextField } from '@/components/ui/Fields';
import { Icon } from '@/components/ui/Icon';
import { normalizeDegrees } from '@/core/geometry/transform';
import { CONNECTION_RULES } from '@/core/model/connectionRules';
import type { StopRef } from '@/core/model/edit';
import type { Connection, MapObject } from '@/core/model/schema';
import { itemCount, linkIdsOf, noteIdsOf, routeIdsOf, type ItemRefs } from '@/core/model/edit';
import { nextObjectName } from '@/features/objects/naming';
import { RouteProperties, SmallButton } from '@/features/routes/RouteProperties';
import { formatArea, formatLength } from '@/features/routes/units';
import { ObjectPictureFields } from '@/features/assets/ObjectPictureFields';
import { hasTypeFields, ObjectsTypePicker, ObjectTypeFieldValues, ObjectTypePicker } from '@/features/objectTypes/ObjectTypeFields';
import { ItemLinks, LinkProperties } from '@/features/links/LinkFields';
import { NoteProperties } from '@/features/notes/NoteProperties';
import { DrawOrderButtons, ItemsLayerPicker } from '@/features/layers/LayerFields';
import { useCreateBlockedReason } from '@/features/layers/LayerBlockedBar';
import { CONNECTION_STYLE } from '@/features/connections/connectionStyle';
import { routeSummary } from '@/features/connections/labels';
import { useProjectStore } from '@/stores/projectStore';
import { useSelectionStore } from './selectionStore';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-b border-line px-3 py-3">
      <h3 className="text-[11px] font-semibold tracking-wide text-fg-subtle uppercase">{title}</h3>
      {children}
    </section>
  );
}

function DangerButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-7 items-center justify-center gap-1.5 rounded-md border border-line text-xs text-fg-muted hover:border-red-500/60 hover:text-red-400"
    >
      <Icon name="trash" size={13} />
      {label}
    </button>
  );
}

/** "Mirrored copy across the axis": selects the copies. Only when the map has a symmetry axis. */
function MirrorButton({ items }: { items: ItemRefs }) {
  const { t } = useTranslation();
  const mode = useProjectStore((s) => s.project.symmetry.mode);
  if (mode === 'none') return null;
  return (
    <SmallButton
      icon="mirror"
      testId="mirror-copy"
      label={t('properties.mirrorCopy')}
      onClick={() => useSelectionStore.getState().select(useProjectStore.getState().mirrorCopy(items))}
    />
  );
}

/** Size and area in the project's units, when the project names a unit or scales map units. */
function RealSize({ object }: { object: MapObject }) {
  const { t, i18n } = useTranslation();
  const units = useProjectStore((s) => s.project.units);
  if (units.name === '' && units.scale === 1) return null;
  const fmt = (n: number) => formatLength(n, units, t, i18n.language);
  return (
    <p data-testid="prop-real-size" className="text-[11px] text-fg-muted">
      {t('properties.realSize')}: <span className="font-mono text-fg tabular-nums">{fmt(object.width)} × {fmt(object.height)}</span> ·{' '}
      {t('properties.area')}: <span className="font-mono text-fg tabular-nums">{formatArea(object.width * object.height, units, t, i18n.language)}</span>
    </p>
  );
}

function ObjectProperties({ object, floorName }: { object: MapObject; floorName: string }) {
  const { t } = useTranslation();
  const update = (patch: Parameters<ReturnType<typeof useProjectStore.getState>['updateObject']>[1]) =>
    useProjectStore.getState().updateObject(object.id, patch);

  return (
    <>
      <Section title={t('properties.object')}>
        <FieldRow label={t('properties.name')}>
          <TextField label={t('properties.name')} testId="prop-name" value={object.name} onCommit={(name) => update({ name })} />
        </FieldRow>
        <ObjectTypePicker object={object} />
        <FieldRow label={t('properties.floor')}>
          <span className="text-xs text-fg">{floorName}</span>
        </FieldRow>
        <ItemsLayerPicker items={{ objectIds: [object.id], stops: [] }} />
        <DrawOrderButtons objectIds={[object.id]} />
      </Section>
      {hasTypeFields(object) && (
        <Section title={t('properties.typeFields')}>
          <ObjectTypeFieldValues object={object} />
        </Section>
      )}
      <Section title={t('properties.position')}>
        <div className="grid grid-cols-2 gap-2">
          <NumberField label={t('properties.x')} testId="prop-x" value={object.x} onCommit={(x) => update({ x })} />
          <NumberField label={t('properties.y')} testId="prop-y" value={object.y} onCommit={(y) => update({ y })} />
        </div>
      </Section>
      <Section title={t('properties.size')}>
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="W" testId="prop-width" value={object.width} onCommit={(width) => update({ width })} />
          <NumberField label="H" testId="prop-height" value={object.height} onCommit={(height) => update({ height })} />
        </div>
        <RealSize object={object} />
        <FieldRow label={t('properties.rotation')}>
          <NumberField
            label="°"
            testId="prop-rotation"
            value={object.rotation}
            onCommit={(deg) => update({ rotation: normalizeDegrees(deg) })}
          />
        </FieldRow>
        <FieldRow label={t('properties.fill')}>
          <ColorField label={t('properties.fill')} value={object.fill} onCommit={(fill) => update({ fill })} />
        </FieldRow>
      </Section>
      <Section title={t('properties.picture')}>
        <ObjectPictureFields object={object} />
      </Section>
      <Section title={t('properties.links')}>
        <ItemLinks end={{ kind: 'object', id: object.id }} floorId={object.floorId} />
      </Section>
      <div className="flex flex-col gap-2 px-3 py-3">
        <MirrorButton items={{ objectIds: [object.id], stops: [] }} />
        <DangerButton
          label={t('properties.deleteObject')}
          onClick={() => useProjectStore.getState().removeItems({ objectIds: [object.id], stops: [] })}
        />
      </div>
    </>
  );
}

function StopProperties({ connection, stopRef, floorNames }: { connection: Connection; stopRef: StopRef; floorNames: Map<string, string> }) {
  const { t } = useTranslation();
  const store = useProjectStore.getState;
  const stop = connection.stops[stopRef.index]!;
  const rules = CONNECTION_RULES[connection.kind];
  const style = CONNECTION_STYLE[connection.kind];
  const canRemoveStop = rules.multiStop && connection.stops.length > 2;

  return (
    <>
      <Section title={t('properties.connection')}>
        <FieldRow label={t('properties.name')}>
          <TextField
            label={t('properties.name')}
            testId="prop-name"
            value={connection.name}
            onCommit={(name) => store().updateConnection(connection.id, { name })}
          />
        </FieldRow>
        <FieldRow label={t('properties.kind')}>
          <span className="flex items-center gap-1.5 text-xs text-fg">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: style.color }} aria-hidden="true" />
            {t(`connectionKinds.${connection.kind}`)}
          </span>
        </FieldRow>
        <FieldRow label={t('properties.route')}>
          <span data-testid="prop-route" className="font-mono text-[11px] break-words text-fg">
            {routeSummary(connection, floorNames)}
          </span>
        </FieldRow>
        <FieldRow label={t('properties.oneWay')}>
          {rules.direction === 'either' ? (
            <input
              type="checkbox"
              aria-label={t('properties.oneWay')}
              checked={connection.oneWay}
              onChange={(e) => store().updateConnection(connection.id, { oneWay: e.target.checked })}
              className="accent-accent"
            />
          ) : (
            <span className="text-[11px] text-fg-subtle">
              {rules.direction === 'oneWay' ? t('properties.oneWayFixed') : t('properties.twoWayFixed')}
            </span>
          )}
        </FieldRow>
      </Section>
      <Section title={t('properties.stopPosition', { floor: floorNames.get(stop.floorId) ?? '' })}>
        <div className="grid grid-cols-2 gap-2">
          <NumberField label={t('properties.x')} testId="prop-x" value={stop.x} onCommit={(x) => store().setStopPosition(stopRef, x, stop.y)} />
          <NumberField label={t('properties.y')} testId="prop-y" value={stop.y} onCommit={(y) => store().setStopPosition(stopRef, stop.x, y)} />
        </div>
      </Section>
      <div className="flex flex-col gap-2 px-3 py-3">
        {canRemoveStop && (
          <DangerButton label={t('properties.removeStop')} onClick={() => store().removeItems({ objectIds: [], stops: [stopRef] })} />
        )}
        <DangerButton label={t('connections.delete')} onClick={() => store().removeConnection(connection.id)} />
      </div>
    </>
  );
}

/** Right sidebar content: edits the current selection. */
export function PropertiesPanel() {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const createBlocked = useCreateBlockedReason();
  const selection = useSelectionStore((s) => s.selection);
  const floorNames = useMemo(() => new Map(project.floors.map((f) => [f.id, f.name])), [project.floors]);

  const count = itemCount(selection);
  const noteIds = noteIdsOf(selection);
  const linkIds = linkIdsOf(selection);
  const routeIds = routeIdsOf(selection);
  const activeFloorId = useProjectStore.getState().activeFloorId;
  const section = (title: string, children: ReactNode) => <Section title={title}>{children}</Section>;
  const danger = (label: string, onClick: () => void) => <DangerButton label={label} onClick={onClick} />;

  if (count === 0) {
    return (
      <div className="px-3 py-4">
        <p className="text-xs font-medium text-fg-muted">{t('properties.nothingSelected')}</p>
        <p className="mt-1 text-xs leading-relaxed text-fg-subtle">{t('properties.hint')}</p>
      </div>
    );
  }

  if (count === 1 && selection.objectIds.length === 1) {
    const object = project.objects.find((o) => o.id === selection.objectIds[0]);
    if (object) return <ObjectProperties key={object.id} object={object} floorName={floorNames.get(object.floorId) ?? ''} />;
  }

  if (count === 1 && noteIds.length === 1) {
    const note = project.notes.find((n) => n.id === noteIds[0]);
    if (note) {
      return (
        <NoteProperties
          key={note.id}
          note={note}
          section={section}
          danger={danger}
          extra={<ItemsLayerPicker items={{ objectIds: [], stops: [], noteIds: [note.id] }} />}
        />
      );
    }
  }

  if (count === 1 && routeIds.length === 1) {
    const route = project.routes.find((r) => r.id === routeIds[0]);
    if (route) {
      return (
        <RouteProperties
          key={route.id}
          route={route}
          section={section}
          danger={danger}
          extra={
            <>
              <ItemsLayerPicker items={{ objectIds: [], stops: [], routeIds: [route.id] }} />
              <MirrorButton items={{ objectIds: [], stops: [], routeIds: [route.id] }} />
            </>
          }
        />
      );
    }
  }

  if (count === 1 && linkIds.length === 1) {
    const link = project.links.find((l) => l.id === linkIds[0]);
    if (link) {
      return (
        <>
          <LinkProperties key={link.id} link={link} floorId={activeFloorId} section={section} />
          <div className="px-3 py-3">
            <DangerButton
              label={t('properties.deleteLink')}
              onClick={() => useProjectStore.getState().removeItems({ objectIds: [], stops: [], linkIds: [link.id] })}
            />
          </div>
        </>
      );
    }
  }

  if (count === 1 && selection.stops.length === 1) {
    const ref = selection.stops[0]!;
    const connection = project.connections.find((c) => c.id === ref.connectionId);
    if (connection?.stops[ref.index]) {
      return <StopProperties key={`${ref.connectionId}:${ref.index}`} connection={connection} stopRef={ref} floorNames={floorNames} />;
    }
  }

  return (
    <>
      <Section title={t('properties.multiple', { n: count })}>
        <p data-testid="prop-multiple" className="text-xs text-fg-muted">
          {t('properties.multipleDetailAll', {
            n: selection.objectIds.length,
            m: selection.stops.length,
            k: noteIds.length,
            l: linkIds.length,
            r: routeIds.length,
          })}
        </p>
        <p className="text-[11px] leading-relaxed text-fg-subtle">{t('properties.shortcuts')}</p>
        {selection.objectIds.length > 1 && <ObjectsTypePicker objectIds={selection.objectIds} />}
        <ItemsLayerPicker items={selection} />
        {selection.objectIds.length > 0 && <DrawOrderButtons objectIds={selection.objectIds} />}
      </Section>
      <div className="flex flex-col gap-2 px-3 py-3">
        {selection.objectIds.length > 1 && (
          <SmallButton
            icon="route"
            testId="route-through"
            label={t('properties.routeThrough')}
            disabled={createBlocked !== ''}
            title={createBlocked || undefined}
            onClick={() => {
              const store = useProjectStore.getState();
              const name = nextObjectName(t('properties.routeThroughName'), store.project.routes.map((r) => r.name));
              const route = store.addRouteThroughObjects(selection.objectIds, name);
              useSelectionStore.getState().select({ objectIds: [], stops: [], routeIds: [route.id] });
            }}
          />
        )}
        <MirrorButton items={selection} />
        <DangerButton
          label={t('properties.deleteSelection')}
          onClick={() => useProjectStore.getState().removeItems(selection)}
        />
      </div>
    </>
  );
}
