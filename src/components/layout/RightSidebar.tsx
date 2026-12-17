import { useTranslation } from 'react-i18next';
import { PanelSection } from './PanelSection';

export function RightSidebar() {
  const { t } = useTranslation();

  return (
    <aside aria-label={t('properties.title')} className="flex w-72 shrink-0 flex-col border-l border-line bg-panel">
      <PanelSection title={t('properties.title')} icon="sliders" className="flex-1">
        <div className="px-3 py-4">
          <p className="text-xs font-medium text-fg-muted">{t('properties.nothingSelected')}</p>
          <p className="mt-1 text-xs leading-relaxed text-fg-subtle">{t('properties.hint')}</p>
        </div>
      </PanelSection>
    </aside>
  );
}
