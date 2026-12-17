import { useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldRow, SelectField, SwatchField, TextAreaField, TextField } from '@/components/ui/Fields';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { floorsTopDown } from '@/core/model/floors';
import { createLink, LINK_TYPE_DEFAULTS, linkEndInfo, linksOf, sameEnd } from '@/core/model/notes';
import { LINE_STYLES, LINK_TYPES, type Link, type LinkEnd, type Project } from '@/core/model/schema';
import { useSelectionStore } from '@/features/selection/selectionStore';
import { useProjectStore } from '@/stores/projectStore';
import { focusItem, focusLink } from './focus';

const LINK_COLORS = [...new Set(Object.values(LINK_TYPE_DEFAULTS).map((d) => d.color)), '#4c8dff', '#ef4444'];

function parseEndKey(key: string): LinkEnd | null {
  const [kind, ...rest] = key.split(':');
  const id = rest.join(':');
  return (kind === 'object' || kind === 'note') && id ? { kind, id } : null;
}

/** Name of a link end, with its floor when it is not on `floorId`. */
function useEndName() {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const floorNames = useMemo(() => new Map(project.floors.map((f) => [f.id, f.name])), [project.floors]);
  return (end: LinkEnd, floorId: string | null) => {
    const info = linkEndInfo(project, end);
    if (!info) return '—';
    return floorId !== null && info.floorId !== floorId
      ? t('properties.otherFloorItem', { name: info.name, floor: floorNames.get(info.floorId) ?? '' })
      : info.name;
  };
}

/** Every object and note of the project except `self`, grouped by floor (top floor first). */
function linkTargets(project: Project, self: LinkEnd) {
  return floorsTopDown(project.floors).flatMap((floor) => {
    const objects = project.objects.filter((o) => o.floorId === floor.id && !(self.kind === 'object' && self.id === o.id));
    const notes = project.notes.filter((n) => n.floorId === floor.id && !(self.kind === 'note' && self.id === n.id));
    return [
      { kind: 'object' as const, floor, items: objects.map((o) => ({ key: `object:${o.id}`, name: o.name })) },
      { kind: 'note' as const, floor, items: notes.map((n) => ({ key: `note:${n.id}`, name: n.title })) },
    ].filter((group) => group.items.length > 0);
  });
}

function TypeChip({ link }: { link: Link }) {
  const { t } = useTranslation();
  return (
    <span className="flex shrink-0 items-center gap-1 text-[11px]" style={{ color: link.color }}>
      <span className="h-0.5 w-3 rounded" style={{ backgroundColor: link.color }} aria-hidden="true" />
      {link.label || t(`linkTypes.${link.type}`)}
    </span>
  );
}

/**
 * "Link lines" section of an object's or note's properties: the item's links (click: edit the
 * link; target button: jump to the other end, also on other floors) and adding a link to any
 * item of the project.
 */
export function ItemLinks({ end, floorId }: { end: LinkEnd; floorId: string }) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const endName = useEndName();
  const links = linksOf(project, end);
  const targets = useMemo(() => linkTargets(project, end), [project, end]);
  const floorNames = new Map(project.floors.map((f) => [f.id, f.name]));

  return (
    <>
      {links.length === 0 ? (
        <p className="text-[11px] leading-relaxed text-fg-subtle">{t('properties.linksEmpty')}</p>
      ) : (
        <ul data-testid="item-links" className="flex flex-col gap-0.5">
          {links.map(({ link, other }) => {
            const outgoing = sameEnd(link.from, end);
            const name = endName(other, floorId);
            return (
              <li key={link.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => useSelectionStore.getState().select({ objectIds: [], stops: [], linkIds: [link.id] })}
                  className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs hover:bg-panel-raised"
                >
                  <TypeChip link={link} />
                  <span className="text-fg-subtle" aria-hidden="true">
                    {link.arrow ? (outgoing ? '→' : '←') : '—'}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-fg">{name}</span>
                </button>
                <IconButton icon="target" label={t('properties.focus', { name })} onClick={() => focusItem(other)} />
              </li>
            );
          })}
        </ul>
      )}
      <select
        aria-label={t('properties.addLink')}
        data-testid="prop-add-link"
        value=""
        onChange={(e) => {
          const to = parseEndKey(e.target.value);
          if (!to) return;
          const link = createLink(end, to);
          useProjectStore.getState().addLink(link);
          useSelectionStore.getState().select({ objectIds: [], stops: [], linkIds: [link.id] });
        }}
        className="h-7 w-full min-w-0 rounded-md border border-line bg-panel-raised px-1.5 text-xs text-fg-muted outline-none hover:border-line-strong focus:border-accent"
      >
        <option value="">{t('properties.addLink')}</option>
        {targets.map((group) => (
          <optgroup
            key={`${group.kind}-${group.floor.id}`}
            label={t(group.kind === 'object' ? 'properties.objectGroup' : 'properties.noteGroup', { floor: floorNames.get(group.floor.id) ?? '' })}
          >
            {group.items.map((item) => (
              <option key={item.key} value={item.key}>
                {item.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </>
  );
}

function EndRow({ label, end, floorId }: { label: string; end: LinkEnd; floorId: string }) {
  const { t } = useTranslation();
  const endName = useEndName();
  const name = endName(end, floorId);
  return (
    <FieldRow label={label}>
      <button
        type="button"
        onClick={() => focusItem(end)}
        title={t('properties.focus', { name })}
        className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs text-fg hover:bg-panel-raised"
      >
        <Icon name={end.kind === 'note' ? 'note' : 'rect'} size={13} className="shrink-0 text-fg-subtle" />
        <span className="truncate">{name}</span>
      </button>
    </FieldRow>
  );
}

/** Properties of a selected link line. */
export function LinkProperties({ link, floorId, section }: { link: Link; floorId: string; section: (title: string, children: ReactNode) => ReactNode }) {
  const { t } = useTranslation();
  const store = useProjectStore.getState;
  return (
    <>
      {section(
        t('properties.link'),
        <>
          <FieldRow label={t('properties.linkType')}>
            <SelectField
              label={t('properties.linkType')}
              testId="prop-link-type"
              value={link.type}
              options={LINK_TYPES.map((type) => ({ value: type, label: t(`linkTypes.${type}`) }))}
              onChange={(type) => store().changeLinkType(link.id, type)}
            />
          </FieldRow>
          <FieldRow label={t('properties.linkLabel')}>
            <TextField
              label={t('properties.linkLabel')}
              testId="prop-link-label"
              value={link.label}
              allowEmpty
              placeholder={t('properties.linkLabelPlaceholder')}
              onCommit={(label) => store().updateLink(link.id, { label })}
            />
          </FieldRow>
          <label className="flex flex-col gap-1 text-[11px] text-fg-muted">
            {t('properties.linkDescription')}
            <TextAreaField
              label={t('properties.linkDescription')}
              testId="prop-link-description"
              rows={3}
              value={link.description}
              onCommit={(description) => store().updateLink(link.id, { description })}
            />
          </label>
        </>,
      )}
      {section(
        t('properties.linkStyle'),
        <>
          <SwatchField label={t('properties.noteColor')} value={link.color} colors={LINK_COLORS} onCommit={(color) => store().updateLink(link.id, { color })} />
          <FieldRow label={t('properties.linkStyle')}>
            <SelectField
              label={t('properties.linkStyle')}
              testId="prop-link-style"
              value={link.style}
              options={LINE_STYLES.map((style) => ({ value: style, label: t(`lineStyles.${style}`) }))}
              onChange={(style) => store().updateLink(link.id, { style })}
            />
          </FieldRow>
          <label className="flex items-center gap-2 text-xs text-fg-muted">
            <input
              type="checkbox"
              data-testid="prop-link-arrow"
              checked={link.arrow}
              onChange={(e) => store().updateLink(link.id, { arrow: e.target.checked })}
              className="accent-accent"
            />
            {t('properties.linkArrow')}
          </label>
        </>,
      )}
      {section(
        t('properties.links'),
        <>
          <EndRow label={t('properties.linkFrom')} end={link.from} floorId={floorId} />
          <EndRow label={t('properties.linkTo')} end={link.to} floorId={floorId} />
          <button
            type="button"
            onClick={() => store().reverseLink(link.id)}
            className="flex h-7 items-center justify-center gap-1.5 rounded-md border border-line text-xs text-fg-muted hover:border-line-strong hover:text-fg"
          >
            <Icon name="swap" size={13} />
            {t('properties.linkReverse')}
          </button>
        </>,
      )}
    </>
  );
}

export { focusLink };
