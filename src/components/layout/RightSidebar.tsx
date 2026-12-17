import { useTranslation } from 'react-i18next';
import { PropertiesPanel } from '@/features/selection/PropertiesPanel';
import { PanelSection } from './PanelSection';

export function RightSidebar() {
  const { t } = useTranslation();

  return (
    <aside aria-label={t('properties.title')} className="flex w-60 shrink-0 flex-col xl:w-72 border-l border-line bg-panel">
      <PanelSection title={t('properties.title')} icon="sliders" className="min-h-0 flex-1">
        <PropertiesPanel />
      </PanelSection>
    </aside>
  );
}
