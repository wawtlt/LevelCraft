import { useTranslation } from 'react-i18next';
import { IconButton } from '@/components/ui/IconButton';
import { EmptyState, PanelSection } from './PanelSection';

export function LeftSidebar() {
  const { t } = useTranslation();

  return (
    <aside
      aria-label={`${t('floors.title')} / ${t('objects.title')}`}
      className="flex w-64 shrink-0 flex-col border-r border-line bg-panel"
    >
      <PanelSection
        title={t('floors.title')}
        icon="layers"
        className="h-1/2 border-b border-line"
        actions={<IconButton icon="plus" label={t('floors.add')} notImplemented />}
      >
        <EmptyState>{t('floors.empty')}</EmptyState>
      </PanelSection>
      <PanelSection title={t('objects.title')} icon="objects" className="flex-1">
        <EmptyState>{t('objects.empty')}</EmptyState>
      </PanelSection>
    </aside>
  );
}
