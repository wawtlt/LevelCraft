import { useTranslation } from 'react-i18next';
import { Icon, type IconName } from '@/components/ui/Icon';
import { AssetLibraryPanel } from '@/features/assets/AssetLibraryPanel';
import { ObjectLibraryPanel } from '@/features/objectTypes/ObjectLibraryPanel';
import { TypeEditorDialog } from '@/features/objectTypes/TypeEditorDialog';
import { PropertiesPanel } from '@/features/selection/PropertiesPanel';
import { useUiStore, type LibraryTab } from '@/stores/uiStore';
import { PanelSection } from './PanelSection';

export function RightSidebar() {
  const { t } = useTranslation();
  const tab = useUiStore((s) => s.libraryTab);
  const setTab = useUiStore((s) => s.setLibraryTab);

  const tabs: Array<[LibraryTab, IconName, string]> = [
    ['objects', 'objects', t('library.tab')],
    ['images', 'image', t('assets.tab')],
  ];
  // The object and image libraries share the lower half: tabs keep the sidebar uncrowded.
  const heading = (
    <div role="tablist" aria-label={`${t('library.title')} / ${t('assets.title')}`} className="flex min-w-0 flex-1 items-center gap-0.5">
      {tabs.map(([id, icon, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={tab === id}
          data-testid={`library-tab-${id}`}
          onClick={() => setTab(id)}
          className="flex h-7 min-w-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-semibold text-fg-subtle aria-selected:bg-panel-raised aria-selected:text-fg"
        >
          <Icon name={icon} size={14} className="shrink-0" />
          <span className="truncate">{label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <aside
      aria-label={`${t('properties.title')} / ${t('library.title')} / ${t('assets.title')}`}
      className="flex w-60 shrink-0 flex-col xl:w-72 border-l border-line bg-panel"
    >
      <PanelSection title={t('properties.title')} icon="sliders" className="min-h-0 flex-1 border-b border-line">
        <PropertiesPanel />
      </PanelSection>
      {tab === 'objects' ? (
        <ObjectLibraryPanel className="h-[45%]" heading={heading} />
      ) : (
        <AssetLibraryPanel className="h-[45%]" heading={heading} />
      )}
      <TypeEditorDialog />
    </aside>
  );
}
