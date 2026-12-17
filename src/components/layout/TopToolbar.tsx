import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MAX_ZOOM, MIN_ZOOM, zoomOf } from '@/core/geometry/viewport';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { useViewportStore } from '@/features/canvas/viewportStore';
import { ExportDialog } from '@/features/export/ExportDialog';
import { ProjectsDialog } from '@/features/persistence/ProjectsDialog';
import { MapSettingsDialog } from '@/features/routes/MapSettingsDialog';
import { createNewProject, saveNow } from '@/features/persistence/persistenceStore';
import { setLanguage } from '@/i18n';
import { isLanguage, LANGUAGE_NAMES, SUPPORTED_LANGUAGES } from '@/i18n/language';
import { useProjectStore } from '@/stores/projectStore';
import { ANNOTATION_MODES, useUiStore, type AnnotationMode, type ToolId, type ViewMode } from '@/stores/uiStore';
import type { IconName } from '@/components/ui/Icon';
import { ProjectTitle } from './ProjectTitle';

const TOOLS: ReadonlyArray<{
  id: ToolId;
  icon: IconName;
  labelKey:
    | 'toolbar.toolSelect'
    | 'toolbar.toolPan'
    | 'toolbar.toolRect'
    | 'toolbar.toolConnect'
    | 'toolbar.toolNote'
    | 'toolbar.toolLink'
    | 'toolbar.toolRoute'
    | 'toolbar.toolMeasure';
}> = [
  { id: 'select', icon: 'select', labelKey: 'toolbar.toolSelect' },
  { id: 'pan', icon: 'pan', labelKey: 'toolbar.toolPan' },
  { id: 'rect', icon: 'rect', labelKey: 'toolbar.toolRect' },
  { id: 'connect', icon: 'link', labelKey: 'toolbar.toolConnect' },
  { id: 'note', icon: 'note', labelKey: 'toolbar.toolNote' },
  { id: 'link', icon: 'linkLine', labelKey: 'toolbar.toolLink' },
  { id: 'route', icon: 'route', labelKey: 'toolbar.toolRoute' },
  { id: 'measure', icon: 'ruler', labelKey: 'toolbar.toolMeasure' },
];

const ANNOTATION_UI: Record<AnnotationMode, { icon: IconName; labelKey: 'toolbar.annotationsShow' | 'toolbar.annotationsFocus' | 'toolbar.annotationsHide' }> = {
  show: { icon: 'eye', labelKey: 'toolbar.annotationsShow' },
  focus: { icon: 'focus', labelKey: 'toolbar.annotationsFocus' },
  hide: { icon: 'eyeOff', labelKey: 'toolbar.annotationsHide' },
};

const VIEWS: ReadonlyArray<{
  id: ViewMode;
  icon: IconName;
  labelKey: 'toolbar.viewShapes' | 'toolbar.viewPixel' | 'toolbar.viewCombined';
}> = [
  { id: 'shapes', icon: 'shapes', labelKey: 'toolbar.viewShapes' },
  { id: 'pixel', icon: 'image', labelKey: 'toolbar.viewPixel' },
  { id: 'combined', icon: 'combined', labelKey: 'toolbar.viewCombined' },
];

/** `wideOnly`: dropped below the xl breakpoint, where every pixel of toolbar width counts. */
function Divider({ wideOnly = false }: { wideOnly?: boolean }) {
  return <div className={`mx-1 h-5 w-px shrink-0 bg-line lg:mx-1.5 ${wideOnly ? 'hidden xl:block' : ''}`} aria-hidden="true" />;
}

export function TopToolbar() {
  const { t, i18n } = useTranslation();
  const activeTool = useUiStore((s) => s.activeTool);
  const setActiveTool = useUiStore((s) => s.setActiveTool);
  const showGrid = useUiStore((s) => s.showGrid);
  const toggleGrid = useUiStore((s) => s.toggleGrid);
  const snapToGrid = useUiStore((s) => s.snapToGrid);
  const toggleSnap = useUiStore((s) => s.toggleSnap);
  const viewMode = useUiStore((s) => s.viewMode);
  const setViewMode = useUiStore((s) => s.setViewMode);
  const currentView = VIEWS.find((v) => v.id === viewMode) ?? VIEWS[0]!;
  const annotations = useUiStore((s) => s.annotations);
  const setAnnotations = useUiStore((s) => s.setAnnotations);
  const annotationUi = ANNOTATION_UI[annotations];
  const zoom = useViewportStore((s) => zoomOf(s.viewport));
  const zoomStep = useViewportStore((s) => s.zoomStep);
  const resetView = useViewportStore((s) => s.resetView);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const canUndo = useProjectStore((s) => s.past.length > 0);
  const canRedo = useProjectStore((s) => s.future.length > 0);
  const [dialog, setDialog] = useState<'projects' | 'export' | null>(null);

  return (
    // Narrow windows: the app name and save-status text collapse, the project name field
    // shrinks, and below ~720 px the toolbar scrolls sideways instead of overlapping.
    <header className="flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden border-b border-line bg-panel px-2 [scrollbar-width:thin]">
      <div className="mr-1 flex shrink-0 items-center gap-2 pl-1 lg:mr-2">
        <div
          className="grid h-6 w-6 place-items-center rounded-md bg-accent text-[11px] font-bold text-white"
          title={t('app.name')}
        >
          LC
        </div>
        <span className="hidden text-sm font-semibold tracking-tight xl:inline">{t('app.name')}</span>
      </div>

      <Divider wideOnly />
      <IconButton icon="filePlus" label={t('toolbar.newProject')} onClick={() => void createNewProject()} />
      <IconButton icon="folder" label={t('toolbar.open')} onClick={() => setDialog('projects')} />
      {/* Below lg: projects save automatically and with Ctrl+S; the button makes room for tools. */}
      <span className="hidden lg:contents">
        <IconButton icon="save" label={t('toolbar.save')} onClick={() => void saveNow()} />
      </span>
      <IconButton icon="export" label={t('toolbar.export')} onClick={() => setDialog('export')} />
      <Divider />
      <ProjectTitle />

      <Divider wideOnly />
      <IconButton icon="undo" label={t('toolbar.undo')} onClick={undo} disabled={!canUndo} />
      <IconButton icon="redo" label={t('toolbar.redo')} onClick={redo} disabled={!canRedo} />

      <Divider />
      <div role="group" aria-label={t('toolbar.tools')} className="flex shrink-0 items-center gap-0.5">
        {TOOLS.map((tool) => (
          // Below lg the pan tool button goes (Space+drag, the middle button and H still pan).
          <span key={tool.id} className={tool.id === 'pan' ? 'hidden lg:contents' : 'contents'}>
            <IconButton icon={tool.icon} label={t(tool.labelKey)} active={activeTool === tool.id} onClick={() => setActiveTool(tool.id)} />
          </span>
        ))}
      </div>

      <div className="min-w-2 flex-1" />

      <div role="group" aria-label={t('toolbar.viewMode')} className="hidden shrink-0 items-center gap-0.5 xl:flex">
        {VIEWS.map((view) => (
          <IconButton
            key={view.id}
            icon={view.icon}
            label={t(view.labelKey)}
            active={viewMode === view.id}
            onClick={() => setViewMode(view.id)}
          />
        ))}
      </div>
      {/* Narrower windows: one button that cycles through the view modes. */}
      <span className="xl:hidden">
        <IconButton
          icon={currentView.icon}
          label={t('toolbar.viewCycle', { mode: t(currentView.labelKey) })}
          onClick={() => setViewMode(VIEWS[(VIEWS.indexOf(currentView) + 1) % VIEWS.length]!.id)}
        />
      </span>
      <Divider wideOnly />

      <IconButton
        icon={annotationUi.icon}
        label={t('toolbar.annotations', { mode: t(annotationUi.labelKey) })}
        active={annotations !== 'hide'}
        onClick={() => setAnnotations(ANNOTATION_MODES[(ANNOTATION_MODES.indexOf(annotations) + 1) % ANNOTATION_MODES.length]!)}
      />
      <IconButton icon="grid" label={t('toolbar.grid')} active={showGrid} onClick={toggleGrid} />
      <IconButton icon="magnet" label={t('toolbar.snap')} active={snapToGrid} onClick={toggleSnap} />

      <Divider />
      <div role="group" aria-label={t('toolbar.zoom')} className="flex shrink-0 items-center">
        {/* Below lg the wheel zooms and the % button resets; − / + make room for the tools. */}
        <span className="hidden lg:contents">
          <IconButton icon="minus" label={t('toolbar.zoomOut')} onClick={() => zoomStep(-1)} disabled={zoom <= MIN_ZOOM} />
        </span>
        <button
          type="button"
          onClick={resetView}
          title={t('toolbar.resetView')}
          aria-label={t('toolbar.resetView')}
          data-testid="zoom-level"
          className="h-7 w-12 shrink-0 rounded-md text-center font-mono text-xs text-fg-muted tabular-nums hover:bg-panel-raised hover:text-fg"
        >
          {Math.round(zoom * 100)}%
        </button>
        <span className="hidden lg:contents">
          <IconButton icon="plus" label={t('toolbar.zoomIn')} onClick={() => zoomStep(1)} disabled={zoom >= MAX_ZOOM} />
        </span>
      </div>

      <Divider />
      <label className="flex shrink-0 items-center gap-1.5 pr-1 text-fg-muted">
        <Icon name="globe" size={14} className="hidden lg:block" />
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

      <ProjectsDialog open={dialog === 'projects'} onClose={() => setDialog(null)} />
      <ExportDialog open={dialog === 'export'} onClose={() => setDialog(null)} />
      {/* Opened from the canvas status bar; mounted here, outside the canvas's pointer handlers. */}
      <MapSettingsDialog />
    </header>
  );
}
