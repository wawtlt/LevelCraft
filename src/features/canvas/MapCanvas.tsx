import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Circle, Group, Layer, Line, Rect, Stage } from 'react-konva';
import type { CenterRect } from '@/core/geometry/types';
import { worldToScreen } from '@/core/geometry/viewport';
import { linkIdsOf, noteIdsOf, routeIdsOf } from '@/core/model/edit';
import { createRoute, ROUTE_KIND_DEFAULTS, routesOnFloor } from '@/core/model/routes';
import { unmatchedObjects } from '@/core/model/symmetry';
import { createLink, createNote, DEFAULT_NOTE_SIZE } from '@/core/model/notes';
import { findKitType } from '@/core/kits/kits';
import { layerView } from '@/core/model/layers';
import { objectsOnFloor } from '@/core/model/project';
import type { Link, LinkEnd, MapObject } from '@/core/model/schema';
import { layoutLinks, linkTouches } from '@/features/links/linkLayout';
import { LinkLines } from '@/features/links/LinkLines';
import { NoteShape } from '@/features/notes/NoteShape';
import { focusField } from '@/lib/focusField';
import { imageEntry, useImageCacheVersion } from '@/features/assets/imageStore';
import { ObjectPicture } from '@/features/assets/ObjectPicture';
import { kitTypeText } from '@/features/objectTypes/kitText';
import { ObjectShape } from '@/features/objectTypes/ObjectShape';
import { ConnectionMarkers } from '@/features/connections/ConnectionMarkers';
import { ConnectionToolBar } from '@/features/connections/ConnectionToolBar';
import { useConnectionToolStore } from '@/features/connections/connectionToolStore';
import { nextObjectName } from '@/features/objects/naming';
import { measure } from '@/features/routes/measureResult';
import { MeasureLine, RouteDraftLine, RouteLines, SymmetryAxis } from '@/features/routes/RouteLines';
import { MeasureToolBar, RouteToolBar } from '@/features/routes/RouteToolBar';
import { LayerBlockedBar, useActiveLayer } from '@/features/layers/LayerBlockedBar';
import { formatLength } from '@/features/routes/units';
import {
  HANDLE_SIZE,
  noteHandles,
  notesOnFloor,
  singleSelectedNote,
  singleSelectedObject,
  singleSelectedRoute,
  transformHandles,
} from '@/features/selection/hitTest';
import { isStopSelected, useSelectionStore } from '@/features/selection/selectionStore';
import { useElementSize } from '@/hooks/useElementSize';
import { useProjectStore } from '@/stores/projectStore';
import { useUiStore } from '@/stores/uiStore';
import { canvasTheme } from '@/styles/theme';
import { CanvasStatusBar } from './CanvasStatusBar';
import { computeGridLines, type GridLineKind } from './grid';
import { useCanvasInteraction, type CanvasActions } from './useCanvasInteraction';
import { GRID_MAJOR_EVERY, useViewportStore } from './viewportStore';

const GRID_STROKE: Record<GridLineKind, string> = {
  minor: canvasTheme.gridMinor,
  major: canvasTheme.gridMajor,
  origin: canvasTheme.gridOrigin,
};

/** Align a 1px line to the pixel grid so it renders crisp. */
const crisp = (position: number) => Math.round(position) + 0.5;

const centered = (rect: CenterRect) => ({
  x: rect.x,
  y: rect.y,
  width: rect.width,
  height: rect.height,
  offsetX: rect.width / 2,
  offsetY: rect.height / 2,
});

export function MapCanvas() {
  const { t, i18n } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = useElementSize(containerRef);
  const viewport = useViewportStore((s) => s.viewport);
  const setCanvasSize = useViewportStore((s) => s.setCanvasSize);
  const showGrid = useUiStore((s) => s.showGrid);
  const activeTool = useUiStore((s) => s.activeTool);
  const viewMode = useUiStore((s) => s.viewMode);
  const annotations = useUiStore((s) => s.annotations);
  const symmetryCheck = useUiStore((s) => s.symmetryCheck);
  const routeKind = useUiStore((s) => s.routeKind);
  // Re-render when a picture finished loading.
  useImageCacheVersion();
  // Only items on shown layers are drawn; objects come in drawing order.
  const fullProject = useProjectStore((s) => s.project);
  const project = useMemo(() => layerView(fullProject, 'visible'), [fullProject]);
  const activeLayerBlocked = useActiveLayer().blocked;
  const activeFloorId = useProjectStore((s) => s.activeFloorId);
  const addRect = useProjectStore((s) => s.addRect);

  useEffect(() => setCanvasSize(width, height), [setCanvasSize, width, height]);

  const connectionDraft = useConnectionToolStore((s) => s.draft);
  const selection = useSelectionStore((s) => s.selection);

  const actions = useMemo<CanvasActions>(
    () => ({
      onPlaceRect: (rect: CenterRect) => {
        const placeType = useUiStore.getState().placeType;
        if (placeType) {
          const object = useProjectStore.getState().placeTypedObject(rect, placeType, kitTypeText);
          useSelectionStore.getState().select({ objectIds: [object.id], stops: [] });
          // Kit types become project types on first use: keep placing the project's copy.
          if (placeType.kind === 'kit' && object.typeId) useUiStore.getState().setPlaceType({ kind: 'type', typeId: object.typeId });
          return;
        }
        const names = useProjectStore.getState().project.objects.map((o) => o.name);
        addRect(rect, nextObjectName(t('objectKinds.rect'), names));
      },
      placeSize: () => {
        const placeType = useUiStore.getState().placeType;
        if (!placeType) return null;
        const project = useProjectStore.getState().project;
        const type =
          placeType.kind === 'type'
            ? project.objectTypes.find((t) => t.id === placeType.typeId)
            : (project.objectTypes.find((t) => t.source === `${placeType.kitId}.${placeType.key}`) ??
              findKitType(placeType.kitId, placeType.key));
        return type ? { width: type.width, height: type.height } : null;
      },
      onPlacePoint: (point) => useConnectionToolStore.getState().placeStop(point),
      onPlaceNote: (rect, at) => {
        const store = useProjectStore.getState();
        // A click (or a tiny drag) makes a default-size note with its corner at the click.
        const area =
          rect && rect.width >= 1 && rect.height >= 1
            ? rect
            : { ...DEFAULT_NOTE_SIZE, x: at.x + DEFAULT_NOTE_SIZE.width / 2, y: at.y + DEFAULT_NOTE_SIZE.height / 2 };
        const title = nextObjectName(t('notes.defaultTitle'), store.project.notes.map((n) => n.title));
        const note = createNote({ floorId: store.activeFloorId, title, ...area });
        store.addNote(note);
        if (useUiStore.getState().annotations === 'hide') useUiStore.getState().setAnnotations('show');
        useUiStore.getState().setActiveTool('select');
        useSelectionStore.getState().select({ objectIds: [], stops: [], noteIds: [note.id] });
        focusField('prop-note-title');
      },
      onCreateLink: (from: LinkEnd, to: LinkEnd) => {
        const link = createLink(from, to);
        useProjectStore.getState().addLink(link);
        if (useUiStore.getState().annotations === 'hide') useUiStore.getState().setAnnotations('show');
        useSelectionStore.getState().select({ objectIds: [], stops: [], linkIds: [link.id] });
      },
      onCreateRoute: (points, closed) => {
        const store = useProjectStore.getState();
        const kind = useUiStore.getState().routeKind;
        const name = nextObjectName(t(`routeKinds.${kind}`), store.project.routes.map((r) => r.name));
        const route = createRoute({ floorId: store.activeFloorId, name, kind, points, ...(closed ? { closed } : {}) });
        store.addRoute(route);
        useUiStore.getState().setActiveTool('select');
        useSelectionStore.getState().select({ objectIds: [], stops: [], routeIds: [route.id] });
      },
      onRemoveRoutePoint: (routeId, index) => {
        const route = useProjectStore.getState().project.routes.find((r) => r.id === routeId);
        if (route && route.points.length > 2) useProjectStore.getState().removeRoutePoint(routeId, index);
      },
    }),
    [addRect, t],
  );

  const { draft, linkDraft, marquee, routeDraft, measurement, finishRoute, cancelRoute, cursor, handlers } = useCanvasInteraction(
    containerRef,
    actions,
  );
  const routes = useMemo(() => routesOnFloor(project, activeFloorId), [project, activeFloorId]);
  // Drawing tools need a shown, unlocked active layer (new items go there).
  const creationBlocked = (activeTool === 'rect' || activeTool === 'note' || activeTool === 'route') && activeLayerBlocked;
  const selectedRouteIds = new Set(routeIdsOf(selection));
  const editingRoute = activeTool === 'select' ? singleSelectedRoute(project, selection) : null;
  const measured = useMemo(() => (measurement ? measure(project, activeFloorId, measurement) : null), [project, activeFloorId, measurement]);
  const unmatched = useMemo(
    () => new Set(symmetryCheck ? unmatchedObjects(project, activeFloorId) : []),
    [symmetryCheck, project, activeFloorId],
  );
  const symmetry = project.symmetry;
  const showAnnotations = annotations !== 'hide';
  const notes = useMemo(() => notesOnFloor(project, activeFloorId), [project, activeFloorId]);
  const linkLayouts = useMemo(() => layoutLinks(project, activeFloorId), [project, activeFloorId]);
  const selectedNoteIds = new Set(noteIdsOf(selection));
  const selectedLinkIds = new Set(linkIdsOf(selection));
  // With a selection, its links stay strong and the rest fade.
  const highlighted =
    selection.objectIds.length + selectedNoteIds.size + selectedLinkIds.size === 0
      ? null
      : new Set(
          project.links
            .filter((l) => selectedLinkIds.has(l.id) || linkTouches(l, new Set(selection.objectIds), selectedNoteIds))
            .map((l) => l.id),
        );
  const floorNames = useMemo(() => new Map(project.floors.map((f) => [f.id, f.name])), [project.floors]);
  const singleNote = showAnnotations && activeTool === 'select' ? singleSelectedNote(project, selection) : null;
  const noteHandlePoints = singleNote && !singleNote.collapsed ? noteHandles(singleNote, viewport) : [];

  const objects = useMemo(() => objectsOnFloor(project, activeFloorId), [project, activeFloorId]);
  const assetById = useMemo(() => new Map(project.assets.map((a) => [a.id, a])), [project.assets]);
  const typeById = useMemo(() => new Map(project.objectTypes.map((type) => [type.id, type])), [project.objectTypes]);

  /** The picture to draw for an object in the current view mode, once it has loaded. */
  const pictureOf = (object: MapObject) => {
    if (viewMode === 'shapes' || !object.image) return null;
    const asset = assetById.get(object.image.assetId);
    if (!asset) return null;
    const entry = imageEntry(asset.blobId);
    return entry.status === 'ready' ? { picture: object.image, asset, image: entry.image } : null;
  };
  const selectedObjects = objects.filter((o) => selection.objectIds.includes(o.id));
  const single = singleSelectedObject(project, selection);
  // Handles only make sense where they can be used: with the select tool.
  const handles = single && activeTool === 'select' ? transformHandles(single, viewport) : null;

  const grid = useMemo(
    () =>
      showGrid
        ? computeGridLines({
            width,
            height,
            offsetX: viewport.offsetX,
            offsetY: viewport.offsetY,
            scale: viewport.scale,
            cellSize: project.grid.size,
            majorEvery: GRID_MAJOR_EVERY,
          })
        : null,
    [showGrid, width, height, viewport, project.grid.size],
  );

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={t('canvas.label')}
      data-testid="map-canvas"
      tabIndex={-1}
      className="absolute inset-0 touch-none overflow-hidden bg-canvas outline-none"
      style={{ cursor }}
      {...handlers}
    >
      {width > 0 && height > 0 && (
        <Stage width={width} height={height} listening={false}>
          <Layer listening={false}>
            {grid?.vertical.map((line) => (
              <Line
                key={`v${line.position}`}
                points={[crisp(line.position), 0, crisp(line.position), height]}
                stroke={GRID_STROKE[line.kind]}
                strokeWidth={1}
                perfectDrawEnabled={false}
              />
            ))}
            {grid?.horizontal.map((line) => (
              <Line
                key={`h${line.position}`}
                points={[0, crisp(line.position), width, crisp(line.position)]}
                stroke={GRID_STROKE[line.kind]}
                strokeWidth={1}
                perfectDrawEnabled={false}
              />
            ))}
          </Layer>

          {/* World layer: children use map units; the layer transform applies the viewport. */}
          <Layer
            listening={false}
            x={viewport.offsetX}
            y={viewport.offsetY}
            scaleX={viewport.scale}
            scaleY={viewport.scale}
          >
            <Group opacity={annotations === 'focus' ? 0.35 : 1} listening={false}>
            {objects.map((object) => {
              const picture = pictureOf(object);
              // Pixel view shows only the picture; objects without one keep their shape so
              // nothing disappears. Combined view outlines pictured objects.
              const shape =
                picture && viewMode === 'pixel' ? null : (
                  <ObjectShape
                    object={object}
                    type={object.typeId === undefined ? undefined : typeById.get(object.typeId)}
                    scale={viewport.scale}
                    outlineOnly={picture !== null}
                  />
                );
              return (
                <Group key={object.id} listening={false}>
                  {picture && <ObjectPicture object={object} {...picture} />}
                  {shape}
                </Group>
              );
            })}
            </Group>
            {objects
              .filter((o) => unmatched.has(o.id))
              .map((object) => (
                <Rect
                  key={`asym-${object.id}`}
                  {...centered(object)}
                  rotation={object.rotation}
                  stroke={canvasTheme.asymmetric}
                  strokeWidth={2}
                  strokeScaleEnabled={false}
                  dash={[5, 3]}
                  perfectDrawEnabled={false}
                />
              ))}
            {showAnnotations && notes.map((note) => <NoteShape key={note.id} note={note} selected={selectedNoteIds.has(note.id)} />)}
            {selectedObjects.map((object) => (
              <Rect
                key={`sel-${object.id}`}
                {...centered(object)}
                rotation={object.rotation}
                stroke={canvasTheme.selection}
                strokeWidth={2}
                strokeScaleEnabled={false}
                perfectDrawEnabled={false}
              />
            ))}
            {draft && (
              <Rect
                {...centered(draft)}
                fill={canvasTheme.draftFill}
                stroke={canvasTheme.draftStroke}
                strokeWidth={1}
                strokeScaleEnabled={false}
                dash={[5, 4]}
              />
            )}
          </Layer>

          {/* Routes, the route being drawn, measurements and the symmetry axis, in screen space. */}
          <Layer listening={false}>
            {symmetry.mode !== 'none' && (
              <SymmetryAxis mode={symmetry.mode} at={worldToScreen(viewport, symmetry)} width={width} height={height} />
            )}
            <RouteLines routes={routes} viewport={viewport} selected={selectedRouteIds} editing={editingRoute} />
            {routeDraft && <RouteDraftLine draft={routeDraft} viewport={viewport} color={ROUTE_KIND_DEFAULTS[routeKind].color} />}
            {measurement && measured && (
              <MeasureLine
                measurement={measurement}
                result={measured}
                viewport={viewport}
                label={formatLength(measured.length, project.units, t, i18n.language)}
              />
            )}
          </Layer>

          {showAnnotations && (
            <Layer listening={false}>
              <LinkLines
                project={project}
                layouts={linkLayouts}
                viewport={viewport}
                selected={selectedLinkIds}
                highlighted={highlighted}
                typeLabel={(link: Link) => t(`linkTypes.${link.type}`)}
                floorName={(floorId) => floorNames.get(floorId) ?? ''}
                draft={linkDraft}
              />
            </Layer>
          )}

          {/* Screen-space overlay: connection markers keep their size at any zoom. */}
          <Layer listening={false}>
            <ConnectionMarkers
              project={project}
              floorId={activeFloorId}
              viewport={viewport}
              isSelected={(connectionId, index) => isStopSelected(selection, { connectionId, index })}
              draft={connectionDraft}
            />
            {handles && (
              <>
                <Line
                  points={[handles.topCenter.x, handles.topCenter.y, handles.rotate.x, handles.rotate.y]}
                  stroke={canvasTheme.selection}
                  strokeWidth={1}
                />
                <Circle
                  x={handles.rotate.x}
                  y={handles.rotate.y}
                  radius={HANDLE_SIZE + 0.5}
                  fill={canvasTheme.handleFill}
                  stroke={canvasTheme.selection}
                  strokeWidth={1.5}
                />
                {handles.handles.map(({ handle, point }) => (
                  <Rect
                    key={handle}
                    x={Math.round(point.x) - HANDLE_SIZE}
                    y={Math.round(point.y) - HANDLE_SIZE}
                    width={HANDLE_SIZE * 2}
                    height={HANDLE_SIZE * 2}
                    fill={canvasTheme.handleFill}
                    stroke={canvasTheme.selection}
                    strokeWidth={1.5}
                  />
                ))}
              </>
            )}
            {noteHandlePoints.map(({ handle, point }) => (
              <Rect
                key={`note-${handle}`}
                x={Math.round(point.x) - HANDLE_SIZE}
                y={Math.round(point.y) - HANDLE_SIZE}
                width={HANDLE_SIZE * 2}
                height={HANDLE_SIZE * 2}
                fill={canvasTheme.handleFill}
                stroke={canvasTheme.selection}
                strokeWidth={1.5}
              />
            ))}
            {marquee && (
              <Rect
                {...marquee}
                fill={canvasTheme.marqueeFill}
                stroke={canvasTheme.selection}
                strokeWidth={1}
                dash={[4, 3]}
              />
            )}
          </Layer>
        </Stage>
      )}
      <ConnectionToolBar />
      {creationBlocked ? (
        <LayerBlockedBar />
      ) : (
        activeTool === 'route' && <RouteToolBar draft={routeDraft} onFinish={() => finishRoute(false)} onCancel={cancelRoute} />
      )}
      {activeTool === 'measure' && <MeasureToolBar measurement={measurement} result={measured} />}
      <CanvasStatusBar />
    </div>
  );
}
