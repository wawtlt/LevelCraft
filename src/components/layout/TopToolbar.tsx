import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { useViewportStore } from '@/features/canvas/viewportStore';
import { setLanguage } from '@/i18n';
import { isLanguage, LANGUAGE_NAMES, SUPPORTED_LANGUAGES } from '@/i18n/language';
import { useUiStore, type ToolId } from '@/stores/uiStore';
import type { IconName } from '@/components/ui/Icon';

const TOOLS: ReadonlyArray<{ id: ToolId; icon: IconName; labelKey: 'toolbar.toolSelect' | 'toolbar.toolPan' | 'toolbar.toolRect' }> = [
  { id: 'select', icon: 'select', labelKey: 'toolbar.toolSelect' },
  { id: 'pan', icon: 'pan', labelKey: 'toolbar.toolPan' },
  { id: 'rect', icon: 'rect', labelKey: 'toolbar.toolRect' },
];

function Divider() {
  return <div className="mx-1.5 h-5 w-px bg-line" aria-hidden="true" />;
}

export function TopToolbar() {
  const { t, i18n } = useTranslation();
  const activeTool = useUiStore((s) => s.activeTool);
  const setActiveTool = useUiStore((s) => s.setActiveTool);
  const showGrid = useUiStore((s) => s.showGrid);
  const toggleGrid = useUiStore((s) => s.toggleGrid);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const toggleSnap = useUiStore((s) => s.toggleSnap);
  const scale = useViewportStore((s) => s.viewport.scale);

  return (
    <header className="flex h-11 shrink-0 items-center gap-0.5 border-b border-line bg-panel px-2">
      <div className="mr-2 flex items-center gap-2 pl-1">
        <div className="grid h-6 w-6 place-items-center rounded-md bg-accent text-[11px] font-bold text-white">
          LC
        </div>
        <span className="text-sm font-semibold tracking-tight">{t('app.name')}</span>
      </div>

      <Divider />
      <IconButton icon="filePlus" label={t('toolbar.newProject')} notImplemented />
      <IconButton icon="folder" label={t('toolbar.open')} notImplemented />
      <IconButton icon="save" label={t('toolbar.save')} notImplemented />
      <IconButton icon="export" label={t('toolbar.export')} notImplemented />

      <Divider />
      <IconButton icon="undo" label={t('toolbar.undo')} notImplemented />
      <IconButton icon="redo" label={t('toolbar.redo')} notImplemented />

      <Divider />
      <div role="group" aria-label={t('toolbar.tools')} className="flex items-center gap-0.5">
        {TOOLS.map((tool) => (
          <IconButton
            key={tool.id}
            icon={tool.icon}
            label={t(tool.labelKey)}
            active={activeTool === tool.id}
            onClick={() => setActiveTool(tool.id)}
          />
        ))}
      </div>

      <div className="flex-1" />

      <IconButton icon="grid" label={t('toolbar.grid')} active={showGrid} onClick={toggleGrid} />
      <IconButton icon="magnet" label={t('toolbar.snap')} active={snapToGrid} onClick={toggleSnap} />

      <Divider />
      <span
        className="w-12 text-center font-mono text-xs text-fg-muted tabular-nums"
        title={t('toolbar.zoom')}
        aria-label={t('toolbar.zoom')}
      >
        {Math.round(scale * 100)}%
      </span>

      <Divider />
      <label className="flex items-center gap-1.5 pr-1 text-fg-muted">
        <Icon name="globe" size={14} />
        <select
          aria-label={t('toolbar.language')}
          value={i18n.language}
          onChange={(e) => {
            if (isLanguage(e.target.value)) setLanguage(e.target.value);
          }}
          className="h-7 rounded-md border border-line bg-panel-raised px-1.5 text-xs text-fg outline-none hover:border-line-strong"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {LANGUAGE_NAMES[lang]}
            </option>
          ))}
        </select>
      </label>
    </header>
  );
}
