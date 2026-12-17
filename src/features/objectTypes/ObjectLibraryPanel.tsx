import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, PanelSection } from '@/components/layout/PanelSection';
import { IconButton } from '@/components/ui/IconButton';
import { KITS, kitsForGenres, kitSource, type Kit, type KitType } from '@/core/kits/kits';
import { createObjectType, parseTypeLibrary, serializeTypeLibrary } from '@/core/model/objectTypes';
import type { ObjectType } from '@/core/model/schema';
import { nextObjectName } from '@/features/objects/naming';
import { downloadText } from '@/lib/download';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore, type PlaceType } from '@/stores/uiStore';
import { GenreDialog } from './GenreDialog';
import { genreLabel, kitCategoryName, kitName, kitTypeName } from './kitText';
import { TypeSwatch } from './TypeSwatch';

const samePlace = (a: PlaceType | null, b: PlaceType) =>
  a !== null &&
  (a.kind === 'kit' && b.kind === 'kit' ? a.kitId === b.kitId && a.key === b.key : a.kind === 'type' && b.kind === 'type' && a.typeId === b.typeId);

function matches(query: string, ...texts: string[]) {
  const q = query.trim().toLocaleLowerCase();
  return q === '' || texts.some((text) => text.toLocaleLowerCase().includes(q));
}

function TypeButton({
  name,
  swatch,
  armed,
  detail,
  onClick,
  trailing,
}: {
  name: string;
  swatch: ReactNode;
  armed: boolean;
  detail?: string;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <li className="mx-1 flex items-center">
      <button
        type="button"
        aria-pressed={armed}
        title={t('library.place', { name })}
        onClick={onClick}
        className={[
          'flex h-7 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left text-xs',
          armed ? 'bg-accent-soft text-fg' : 'text-fg-muted hover:bg-panel-raised hover:text-fg',
        ].join(' ')}
      >
        {swatch}
        <span className="min-w-0 flex-1 truncate">{name}</span>
        {detail && <span className="shrink-0 font-mono text-[10px] text-fg-subtle">{detail}</span>}
      </button>
      {trailing}
    </li>
  );
}

/**
 * Object library: the project's own types and the built-in genre kits. Picking a type arms
 * the rectangle tool with it (click = type's size, drag = any size); Esc stops.
 */
export function ObjectLibraryPanel({ className, heading }: { className?: string; heading?: ReactNode }) {
  const { t } = useTranslation();
  const project = useProjectStore((s) => s.project);
  const placeType = useUiStore((s) => s.placeType);
  const setPlaceType = useUiStore((s) => s.setPlaceType);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [genreDialog, setGenreDialog] = useState(false);
  const [message, setMessage] = useState<{ text: string; errors: string[] } | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const kits = showAll ? [...KITS] : kitsForGenres(project.genres);
  const usage = useMemo(() => {
    const counts = new Map<string, number>();
    for (const o of project.objects) if (o.typeId) counts.set(o.typeId, (counts.get(o.typeId) ?? 0) + 1);
    return counts;
  }, [project.objects]);

  const arm = (ref: PlaceType) => setPlaceType(samePlace(placeType, ref) ? null : ref);
  const armedType = (type: ObjectType): PlaceType => ({ kind: 'type', typeId: type.id });
  // A kit type already copied into the project arms the project's copy.
  const kitRef = (kit: Kit, kitType: KitType): PlaceType => {
    const copy = project.objectTypes.find((type) => type.source === kitSource(kit.id, kitType.key));
    return copy ? armedType(copy) : { kind: 'kit', kitId: kit.id, key: kitType.key };
  };

  const projectTypes = project.objectTypes.filter((type) => matches(query, type.name, type.category));
  const armedName = (() => {
    if (!placeType) return null;
    if (placeType.kind === 'type') return project.objectTypes.find((type) => type.id === placeType.typeId)?.name ?? null;
    return kitTypeName(placeType.kitId, placeType.key);
  })();

  const newType = () => {
    const type = createObjectType({
      name: nextObjectName(t('library.newTypeName'), project.objectTypes.map((type) => type.name)),
      category: kitCategoryName('custom'),
      shape: 'marker',
      icon: 'sparkle',
    });
    useProjectStore.getState().addObjectType(type);
    useUiStore.getState().setEditingTypeId(type.id);
  };

  const importTypes = async (file: File) => {
    const parsed = parseTypeLibrary(await file.text());
    if (!parsed.ok) {
      setMessage({ text: t('library.importFailed'), errors: parsed.errors.slice(0, 5) });
      return;
    }
    const result = useProjectStore.getState().importObjectTypes(parsed.types);
    setMessage({ text: t('library.imported', result), errors: [] });
  };

  const genres = project.genres.map(genreLabel).join(', ');
  let anyKitMatch = false;

  return (
    <PanelSection
      title={t('library.title')}
      heading={heading}
      icon="objects"
      className={className}
      actions={
        <>
          <IconButton icon="plus" label={t('library.newType')} onClick={newType} />
          <IconButton icon="folder" label={t('library.importTypes')} onClick={() => importInput.current?.click()} />
          <IconButton
            icon="export"
            label={t('library.exportTypes')}
            disabled={project.objectTypes.length === 0}
            onClick={() =>
              downloadText(serializeTypeLibrary(project.objectTypes), `${project.name || 'levelcraft'}-types.json`, 'application/json')
            }
          />
        </>
      }
    >
      <div data-testid="object-library" className="flex min-h-full flex-col">
        <input
          ref={importInput}
          type="file"
          accept=".json,application/json"
          className="hidden"
          data-testid="type-import-input"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void importTypes(file);
          }}
        />
        <div className="sticky top-0 z-10 flex flex-col gap-1.5 border-b border-line bg-panel px-2 py-2">
          <button
            type="button"
            onClick={() => setGenreDialog(true)}
            title={t('library.editGenres')}
            data-testid="genre-button"
            className="flex h-7 items-center gap-1.5 rounded-md border border-line px-2 text-left text-[11px] text-fg-muted hover:border-line-strong hover:text-fg"
          >
            <span className="min-w-0 flex-1 truncate">{genres ? t('library.genres', { list: genres }) : t('library.noGenre')}</span>
            <span aria-hidden="true">▾</span>
          </button>
          <input
            type="search"
            aria-label={t('library.search')}
            placeholder={t('library.search')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-7 rounded-md border border-line bg-panel-raised px-2 text-xs text-fg outline-none placeholder:text-fg-subtle focus:border-accent"
          />
          {project.genres.length > 0 && (
            <label className="flex items-center gap-1.5 text-[11px] text-fg-muted">
              <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="accent-accent" />
              {t('library.showAll')}
            </label>
          )}
          {armedName && (
            <p role="status" className="rounded-md bg-accent-soft px-2 py-1 text-[11px] leading-snug text-accent">
              {t('library.placing', { name: armedName })}
            </p>
          )}
          {message && (
            <div role="alert" className="text-[11px] leading-snug text-fg-muted">
              <p>{message.text}</p>
              {message.errors.map((error) => (
                <p key={error} className="truncate text-red-400" title={error}>
                  {error}
                </p>
              ))}
            </div>
          )}
        </div>

        {projectTypes.length > 0 && (
          <section aria-label={t('library.inProject')} className="py-1">
            <h3 className="px-3 pt-1 pb-0.5 text-[10px] font-semibold tracking-wide text-fg-subtle uppercase">{t('library.inProject')}</h3>
            <ul data-testid="project-types">
              {projectTypes.map((type) => (
                <TypeButton
                  key={type.id}
                  name={type.name}
                  swatch={<TypeSwatch shape={type.shape} color={type.color} icon={type.icon} />}
                  armed={samePlace(placeType, armedType(type))}
                  detail={usage.get(type.id) ? t('library.used', { n: usage.get(type.id) }) : undefined}
                  onClick={() => arm(armedType(type))}
                  trailing={
                    <IconButton
                      icon="pencil"
                      label={t('library.editType', { name: type.name })}
                      onClick={() => useUiStore.getState().setEditingTypeId(type.id)}
                    />
                  }
                />
              ))}
            </ul>
          </section>
        )}

        {kits.map((kit) => {
          const types = kit.types.filter((kitType) => matches(query, kitTypeName(kit.id, kitType.key), kitCategoryName(kitType.category)));
          if (types.length === 0) return null;
          anyKitMatch = true;
          const categories = [...new Set(types.map((type) => type.category))];
          return (
            <section key={kit.id} aria-label={kitName(kit.id)} className="border-t border-line py-1">
              <h3 className="px-3 pt-1 text-[11px] font-semibold text-fg">{kitName(kit.id)}</h3>
              {categories.map((category) => (
                <div key={category}>
                  <p className="px-3 pt-1 pb-0.5 text-[10px] tracking-wide text-fg-subtle uppercase">{kitCategoryName(category)}</p>
                  <ul>
                    {types
                      .filter((type) => type.category === category)
                      .map((kitType) => {
                        const ref = kitRef(kit, kitType);
                        return (
                          <TypeButton
                            key={kitType.key}
                            name={kitTypeName(kit.id, kitType.key)}
                            swatch={<TypeSwatch shape={kitType.shape} color={kitType.color} icon={kitType.icon} />}
                            armed={samePlace(placeType, ref)}
                            onClick={() => arm(ref)}
                          />
                        );
                      })}
                  </ul>
                </div>
              ))}
            </section>
          );
        })}
        {!anyKitMatch && projectTypes.length === 0 && <EmptyState>{t('library.empty')}</EmptyState>}
      </div>
      <GenreDialog open={genreDialog} onClose={() => setGenreDialog(false)} />
    </PanelSection>
  );
}
