import { imageRectInBox } from '@/core/geometry/imageFit';
import { textWidthEm, wrapText } from '@/core/geometry/linkGeometry';
import { NOTE_TITLE_HEIGHT, noteRect } from '@/core/model/notes';
import { clean, rectBounds, type Bounds } from '@/core/geometry/transform';
import { stopsOnFloor } from '@/core/model/connections';
import { objectsOnFloor } from '@/core/model/project';
import type { Link, MapObject, Note, Project } from '@/core/model/schema';
import { mapIconPath } from '@/features/objectTypes/mapIcons';
import {
  BADGE_FONT_PX,
  ICON_STROKE_PX,
  iconSize,
  MARKER_ICON_COLOR,
  sequenceBadge,
  SHAPE_FILL_ALPHA,
  ZONE_DASH_PX,
} from '@/features/objectTypes/typeStyle';
import { layoutLinks } from '@/features/links/linkLayout';
import { routeSegments } from '@/core/model/routes';
import { ARROW_SIZE, MIN_ARROW_SEGMENT, ROUTE_WIDTH, START_DOT_RADIUS } from '@/features/routes/routeStyle';
import { LINE_DASH, LINK_LABEL_FONT, MIN_LABELED_LENGTH } from '@/features/links/linkStyle';
import {
  categoryWidth,
  NOTE_BODY_FONT,
  NOTE_BODY_LINE_HEIGHT,
  NOTE_CATEGORY_FONT,
  NOTE_PADDING,
  NOTE_RADIUS,
  NOTE_TITLE_FONT,
} from '@/features/notes/noteStyle';
import type { ViewMode } from '@/stores/uiStore';
import { CONNECTION_STYLE } from '@/features/connections/connectionStyle';
import { stopLabel } from '@/features/connections/labels';
import { canvasTheme } from '@/styles/theme';

/**
 * Floor plans as standalone SVG documents (pure string building, no DOM).
 * The SVG uses map units as its user coordinate system, so the file stays engine-friendly:
 * an object at (x, y) in the project is at (x, y) in the SVG. Each object carries data-*
 * attributes (id, name, position, size, rotation) for scripts that read the plan.
 */

export const EXPORT_PIXELS_PER_UNIT = 32;
/** Empty space around the content, in map units. */
export const EXPORT_PADDING = 2;
/** Marker radius in map units (the canvas uses a fixed screen size; files use world size). */
const MARKER_RADIUS = 0.35;
const FONT = 'Inter, Segoe UI, Noto Sans JP, sans-serif';
const DEFAULT_BOUNDS: Bounds = { minX: 0, minY: 0, maxX: 20, maxY: 12 };

export interface SvgExportOptions {
  floorId: string;
  /** World region to draw (use projectExportBounds so every floor shares the same frame). */
  bounds: Bounds;
  grid: boolean;
  /** Title drawn in the top-left corner; omitted when empty. */
  title: string;
  pixelsPerUnit?: number;
  /** Look of the objects (default shapes). Pictures need their data in `images`. */
  view?: ViewMode;
  /** Image data URLs by blob id (objects whose picture is missing here fall back to shapes). */
  images?: Readonly<Record<string, string>>;
  /** Draw notes and link lines (default false). */
  annotations?: boolean;
  /** Text on a link line when it has no label of its own (localized type name). */
  linkTypeLabel?: (link: Link) => string;
}

/** Cuts text to fit `maxEm` (estimated), adding an ellipsis. */
function fitText(text: string, maxEm: number): string {
  if (textWidthEm(text) <= maxEm) return text;
  let out = '';
  for (const ch of text) {
    if (textWidthEm(`${out}${ch}…`) > maxEm) break;
    out += ch;
  }
  return `${out}…`;
}

function noteSvg(note: Note, stroke: string): string {
  const rect = noteRect(note);
  const left = note.x - note.width / 2;
  const top = note.y - note.height / 2;
  const bar = Math.min(NOTE_TITLE_HEIGHT, rect.height);
  const catWidth = categoryWidth(note);
  const titleX = NOTE_TITLE_HEIGHT * 0.8;
  const titleEm = (note.width - titleX - NOTE_PADDING - catWidth) / NOTE_TITLE_FONT;
  const parts = [
    `<rect width="${num(note.width)}" height="${num(rect.height)}" rx="${NOTE_RADIUS}" fill="${canvasTheme.noteBackground}"/>`,
    `<rect width="${num(note.width)}" height="${num(rect.height)}" rx="${NOTE_RADIUS}" fill="${note.color}" fill-opacity="0.1" stroke="${note.color}" stroke-width="${stroke}"/>`,
    `<rect width="${num(note.width)}" height="${num(bar)}" rx="${NOTE_RADIUS}" fill="${note.color}" fill-opacity="0.32"/>`,
    `<text x="${num(titleX)}" y="${num(bar / 2)}" font-size="${NOTE_TITLE_FONT}" font-weight="bold" dominant-baseline="central" fill="${canvasTheme.noteText}">${escapeXml(fitText(note.title, titleEm))}</text>`,
  ];
  if (catWidth > 0) {
    parts.push(
      `<text x="${num(note.width - NOTE_PADDING)}" y="${num(bar / 2)}" font-size="${NOTE_CATEGORY_FONT}" text-anchor="end" dominant-baseline="central" fill="${note.color}">${escapeXml(fitText(note.category, catWidth / NOTE_CATEGORY_FONT))}</text>`,
    );
  }
  if (!note.collapsed && note.body !== '') {
    const lineHeight = NOTE_BODY_FONT * NOTE_BODY_LINE_HEIGHT;
    const maxLines = Math.max(0, Math.floor((rect.height - bar - NOTE_PADDING * 2) / lineHeight));
    const lines = wrapText(note.body, (note.width - NOTE_PADDING * 2) / NOTE_BODY_FONT);
    const shown = lines.slice(0, maxLines);
    if (lines.length > maxLines && shown.length > 0) shown[shown.length - 1] = `${shown[shown.length - 1]}…`;
    const tspans = shown
      .map((line, i) => `<tspan x="${NOTE_PADDING}" y="${num(bar + NOTE_PADDING + i * lineHeight)}">${escapeXml(line)}</tspan>`)
      .join('');
    parts.push(`<text font-size="${NOTE_BODY_FONT}" dominant-baseline="hanging" fill="${canvasTheme.noteBody}">${tspans}</text>`);
  }
  const attrs = `data-note-id="${escapeXml(note.id)}" data-title="${escapeXml(note.title)}" data-category="${escapeXml(note.category)}"`;
  return `<g ${attrs} transform="translate(${num(left)} ${num(top)})"><title>${escapeXml(note.title)}</title>${parts.join('')}</g>`;
}

/** Blob ids of the pictures a floor export needs. */
export function floorImageBlobIds(project: Project, floorId: string): string[] {
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  return [
    ...new Set(
      objectsOnFloor(project, floorId).flatMap((o) => {
        const asset = o.image ? assets.get(o.image.assetId) : undefined;
        return asset ? [asset.blobId] : [];
      }),
    ),
  ];
}

/** Formats numbers compactly for SVG attributes. */
export function num(value: number): string {
  const rounded = Math.round(value * 10000) / 10000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * One frame for all floors: the bounds of everything in the project plus padding, expanded
 * outwards to whole grid cells. Exporting every floor with it gives images that overlay exactly.
 */
export function projectExportBounds(project: Project, padding = EXPORT_PADDING, options: { notes?: boolean } = {}): Bounds {
  const xs: number[] = [];
  const ys: number[] = [];
  const rects = [...project.objects, ...(options.notes ? project.notes.map(noteRect) : [])];
  for (const rect of rects) {
    const b = rectBounds(rect);
    xs.push(b.minX, b.maxX);
    ys.push(b.minY, b.maxY);
  }
  for (const connection of project.connections) {
    for (const stop of connection.stops) {
      xs.push(stop.x);
      ys.push(stop.y);
    }
  }
  for (const route of project.routes) {
    for (const point of route.points) {
      xs.push(point.x);
      ys.push(point.y);
    }
  }
  if (xs.length === 0) return DEFAULT_BOUNDS;
  const g = project.grid.size;
  // clean(): rotated bounds carry float noise (1.9999999…) that would add a whole cell.
  const cells = (value: number) => clean(value / g);
  return {
    minX: Math.floor(cells(Math.min(...xs) - padding)) * g,
    minY: Math.floor(cells(Math.min(...ys) - padding)) * g,
    maxX: Math.ceil(cells(Math.max(...xs) + padding)) * g,
    maxY: Math.ceil(cells(Math.max(...ys) + padding)) * g,
  };
}

export function exportPixelSize(bounds: Bounds, pixelsPerUnit = EXPORT_PIXELS_PER_UNIT) {
  return {
    width: Math.max(1, Math.round((bounds.maxX - bounds.minX) * pixelsPerUnit)),
    height: Math.max(1, Math.round((bounds.maxY - bounds.minY) * pixelsPerUnit)),
  };
}

function gridLines(project: Project, b: Bounds, px: number): string {
  const g = project.grid.size;
  const lines: string[] = [];
  const line = (x1: number, y1: number, x2: number, y2: number, i: number, origin: boolean) => {
    const color = origin ? canvasTheme.gridOrigin : i % 5 === 0 ? canvasTheme.gridMajor : canvasTheme.gridMinor;
    lines.push(`<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${color}" stroke-width="${num(1 / px)}"/>`);
  };
  for (let i = Math.ceil(b.minX / g); i * g <= b.maxX + 1e-9; i++) line(i * g, b.minY, i * g, b.maxY, i, i === 0);
  for (let i = Math.ceil(b.minY / g); i * g <= b.maxY + 1e-9; i++) line(b.minX, i * g, b.maxX, i * g, i, i === 0);
  return `<g id="grid">${lines.join('')}</g>`;
}

/** Renders one floor as an SVG document string. */
export function renderFloorSvg(project: Project, options: SvgExportOptions): string {
  const px = options.pixelsPerUnit ?? EXPORT_PIXELS_PER_UNIT;
  const b = options.bounds;
  const { width, height } = exportPixelSize(b, px);
  const floor = project.floors.find((f) => f.id === options.floorId);
  if (!floor) throw new Error(`Unknown floor "${options.floorId}"`);
  const floorNames = new Map(project.floors.map((f) => [f.id, f.name]));
  const stroke = num(1.5 / px);
  const view = options.view ?? 'shapes';
  const images = options.images ?? {};
  const assets = new Map(project.assets.map((a) => [a.id, a]));

  // Each picture is stored once as a <symbol> and placed with <use>, however many objects show it.
  const symbols = new Map<string, string>();
  const symbolFor = (blobId: string, w: number, h: number, pixelated: boolean) => {
    let id = symbols.get(blobId);
    if (!id) {
      id = `lc-image-${symbols.size + 1}`;
      symbols.set(blobId, id);
      defs.push(
        `<symbol id="${id}" viewBox="0 0 ${num(w)} ${num(h)}" preserveAspectRatio="none">` +
          `<image width="${num(w)}" height="${num(h)}" preserveAspectRatio="none"` +
          `${pixelated ? ' style="image-rendering:pixelated"' : ''} href="${images[blobId]}"/></symbol>`,
      );
    }
    return id;
  };
  const defs: string[] = [];
  let clipCount = 0;

  const pictureOf = (o: MapObject): string => {
    if (view === 'shapes' || !o.image) return '';
    const asset = assets.get(o.image.assetId);
    if (!asset || images[asset.blobId] === undefined) return '';
    const p = o.image;
    const r = imageRectInBox(o.width, o.height, asset.width, asset.height, p);
    const symbol = symbolFor(asset.blobId, asset.width, asset.height, asset.pixelated);
    let clip = '';
    if (p.clip) {
      const clipId = `lc-clip-${++clipCount}`;
      defs.push(
        `<clipPath id="${clipId}"><rect x="${num(-o.width / 2)}" y="${num(-o.height / 2)}" width="${num(o.width)}" height="${num(o.height)}"/></clipPath>`,
      );
      clip = ` clip-path="url(#${clipId})"`;
    }
    return (
      `<g class="picture"${clip}${p.opacity < 1 ? ` opacity="${num(p.opacity)}"` : ''}>` +
      `<g transform="translate(${num(p.offsetX)} ${num(p.offsetY)}) rotate(${num(p.rotation)})">` +
      `<use href="#${symbol}" x="${num(r.x - p.offsetX)}" y="${num(r.y - p.offsetY)}" width="${num(r.width)}" height="${num(r.height)}"/>` +
      `</g></g>`
    );
  };

  const types = new Map(project.objectTypes.map((type) => [type.id, type]));
  const objects = objectsOnFloor(project, floor.id).map((o) => {
    const type = o.typeId === undefined ? undefined : types.get(o.typeId);
    const attrs = [
      `data-id="${escapeXml(o.id)}"`,
      `data-name="${escapeXml(o.name)}"`,
      ...(o.layerId ? [`data-layer-id="${escapeXml(o.layerId)}"`] : []),
      ...(type ? [`data-type-id="${escapeXml(type.id)}"`, `data-type="${escapeXml(type.name)}"`] : []),
      `data-x="${num(o.x)}"`,
      `data-y="${num(o.y)}"`,
      `data-width="${num(o.width)}"`,
      `data-height="${num(o.height)}"`,
      `data-rotation="${num(o.rotation)}"`,
    ].join(' ');
    const picture = pictureOf(o);
    const box = `x="${num(-o.width / 2)}" y="${num(-o.height / 2)}" width="${num(o.width)}" height="${num(o.height)}"`;
    // Same rules as the canvas: pixel view hides the shape of pictured objects, combined
    // view keeps only its outline.
    const kind = type?.shape ?? 'box';
    const paint = picture
      ? `fill="none" stroke="${o.fill}"`
      : `fill="${o.fill}" fill-opacity="${SHAPE_FILL_ALPHA[kind]}" stroke="${o.fill}"`;
    let shape = '';
    if (!(picture && view === 'pixel')) {
      if (kind === 'marker') {
        const hw = o.width / 2;
        const hh = o.height / 2;
        shape =
          `<ellipse rx="${num(hw)}" ry="${num(hh)}" ${paint} stroke-width="${stroke}"/>` +
          `<path d="M${num(-hw * 0.28)} ${num(-hh * 0.86)}L0 ${num(-hh * 1.22)}L${num(hw * 0.28)} ${num(-hh * 0.86)}z" fill="${o.fill}"/>`;
      } else {
        const dash = kind === 'zone' ? ` stroke-dasharray="${ZONE_DASH_PX.map((d) => num(d / px)).join(' ')}"` : '';
        shape = `<rect ${box} ${paint} stroke-width="${stroke}"${dash}/>`;
      }
    }
    // Icon and sequence number stay upright (outside the rotated group), as on the canvas.
    let overlay = '';
    const iconPath = type ? mapIconPath(type.icon) : null;
    const size = iconPath && shape ? iconSize(o, kind, px) : 0;
    if (iconPath && size > 0) {
      overlay += `<path class="icon" d="${iconPath}" transform="translate(${num(o.x - size / 2)} ${num(o.y - size / 2)}) scale(${num(size / 24)})" fill="none" stroke="${kind === 'marker' ? MARKER_ICON_COLOR : o.fill}" stroke-width="${num((ICON_STROKE_PX / px) * (24 / size))}" stroke-linecap="round" stroke-linejoin="round"/>`;
    }
    const badge = sequenceBadge(o, type);
    if (badge !== null && shape) {
      const r = (BADGE_FONT_PX * 0.85) / px;
      const bx = o.x + o.width / 2;
      const by = o.y - o.height / 2;
      overlay +=
        `<circle cx="${num(bx)}" cy="${num(by)}" r="${num(r)}" fill="${canvasTheme.background}" stroke="${o.fill}" stroke-width="${num(1 / px)}"/>` +
        `<text x="${num(bx)}" y="${num(by)}" font-size="${num(BADGE_FONT_PX / px)}" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="${o.fill}">${escapeXml(badge)}</text>`;
    }
    const object =
      `<g ${attrs} transform="translate(${num(o.x)} ${num(o.y)}) rotate(${num(o.rotation)})">` +
      `<title>${escapeXml(type ? `${o.name} (${type.name})` : o.name)}</title>${picture}${shape}</g>`;
    return overlay ? `${object}<g class="object-overlay" data-for="${escapeXml(o.id)}">${overlay}</g>` : object;
  });

  // Routes: polyline / polygon, direction chevrons in the middle of long segments, start dot, name.
  const routes = project.routes
    .filter((r) => r.floorId === floor.id)
    .map((route) => {
      const dash = LINE_DASH[route.style];
      const points = route.points.map((p) => `${num(p.x)},${num(p.y)}`).join(' ');
      const tag = route.closed && route.points.length > 2 ? 'polygon' : 'polyline';
      const parts = [
        `<${tag} points="${points}" fill="none" stroke="${route.color}" stroke-width="${num(ROUTE_WIDTH / px)}" stroke-linecap="round" stroke-linejoin="round"` +
          `${dash ? ` stroke-dasharray="${dash.map((d) => num(d / px)).join(' ')}"` : ''}/>`,
      ];
      if (route.arrow) {
        const size = ARROW_SIZE / px;
        for (const [a, z] of routeSegments(route)) {
          const length = Math.hypot(z.x - a.x, z.y - a.y);
          if (length * px < MIN_ARROW_SEGMENT) continue;
          const d = { x: (z.x - a.x) / length, y: (z.y - a.y) / length };
          const tip = { x: (a.x + z.x) / 2 + (d.x * size) / 2, y: (a.y + z.y) / 2 + (d.y * size) / 2 };
          const back = { x: tip.x - d.x * size, y: tip.y - d.y * size };
          const w = size * 0.7;
          parts.push(
            `<path class="arrow" d="M${num(back.x - d.y * w)} ${num(back.y + d.x * w)}L${num(tip.x)} ${num(tip.y)}L${num(back.x + d.y * w)} ${num(back.y - d.x * w)}" ` +
              `fill="none" stroke="${route.color}" stroke-width="${num(2 / px)}" stroke-linecap="round" stroke-linejoin="round"/>`,
          );
        }
      }
      const start = route.points[0]!;
      parts.push(`<circle cx="${num(start.x)}" cy="${num(start.y)}" r="${num(START_DOT_RADIUS / px)}" fill="${route.color}"/>`);
      if (route.name) {
        parts.push(
          `<text x="${num(start.x)}" y="${num(start.y - 10 / px)}" font-size="${num(LINK_LABEL_FONT / px)}" text-anchor="middle" fill="${route.color}">${escapeXml(route.name)}</text>`,
        );
      }
      const description = route.description ? `<desc>${escapeXml(route.description)}</desc>` : '';
      return (
        `<g data-route-id="${escapeXml(route.id)}" data-kind="${route.kind}" data-name="${escapeXml(route.name)}"${route.closed ? ' data-closed="true"' : ''}>` +
        `<title>${escapeXml(route.name)}</title>${description}${parts.join('')}</g>`
      );
    });

  let annotations = '';
  if (options.annotations) {
    const floorNames = new Map(project.floors.map((f) => [f.id, f.name]));
    const arrows = new Map<string, string>();
    const arrowFor = (color: string) => {
      let id = arrows.get(color);
      if (!id) {
        id = `lc-arrow-${arrows.size + 1}`;
        arrows.set(color, id);
        defs.push(
          `<marker id="${id}" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">` +
            `<path d="M0 0L10 5L0 10z" fill="${color}"/></marker>`,
        );
      }
      return id;
    };
    const fontSize = LINK_LABEL_FONT / px;
    const lines = layoutLinks(project, floor.id).map(({ link, start, end, far }) => {
      const dash = LINE_DASH[link.style];
      const length = Math.hypot(end.x - start.x, end.y - start.y) * px;
      const label = link.label || options.linkTypeLabel?.(link) || link.type;
      const mid = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      const labelWidth = (textWidthEm(label) * LINK_LABEL_FONT + 8) / px;
      const parts = [
        `<line x1="${num(start.x)}" y1="${num(start.y)}" x2="${num(end.x)}" y2="${num(end.y)}" stroke="${link.color}" stroke-width="${stroke}"` +
          `${dash ? ` stroke-dasharray="${dash.map((d) => num(d / px)).join(' ')}"` : ''}${link.arrow ? ` marker-end="url(#${arrowFor(link.color)})"` : ''}/>`,
      ];
      if (length >= MIN_LABELED_LENGTH) {
        parts.push(
          `<rect x="${num(mid.x - labelWidth / 2)}" y="${num(mid.y - (fontSize + 6 / px) / 2)}" width="${num(labelWidth)}" height="${num(fontSize + 6 / px)}" rx="${num(4 / px)}" fill="${canvasTheme.background}" stroke="${link.color}" stroke-width="${num(1 / px)}"/>`,
          `<text x="${num(mid.x)}" y="${num(mid.y)}" font-size="${num(fontSize)}" text-anchor="middle" dominant-baseline="central" fill="${link.color}">${escapeXml(label)}</text>`,
        );
      }
      if (far) {
        const p = far.at === 'to' ? end : start;
        parts.push(
          `<circle cx="${num(p.x)}" cy="${num(p.y)}" r="${num(5 / px)}" fill="${canvasTheme.background}" stroke="${link.color}" stroke-width="${stroke}"/>`,
          `<text x="${num(p.x + 9 / px)}" y="${num(p.y)}" font-size="${num(fontSize)}" dominant-baseline="central" fill="${link.color}">${escapeXml(`${far.info.name} (${floorNames.get(far.info.floorId) ?? ''})`)}</text>`,
        );
      }
      const attrs = `data-link-id="${escapeXml(link.id)}" data-type="${link.type}" data-from="${escapeXml(`${link.from.kind}:${link.from.id}`)}" data-to="${escapeXml(`${link.to.kind}:${link.to.id}`)}"`;
      const description = link.description ? `<desc>${escapeXml(link.description)}</desc>` : '';
      return `<g ${attrs}${far ? ' opacity="0.65"' : ''}><title>${escapeXml(label)}</title>${description}${parts.join('')}</g>`;
    });
    const notes = project.notes.filter((n) => n.floorId === floor.id).map((n) => noteSvg(n, stroke));
    annotations = `<g id="links">${lines.join('')}</g><g id="notes">${notes.join('')}</g>`;
  }

  const links = project.connections
    .filter((c) => c.stops.length === 2 && c.stops.every((s) => s.floorId === floor.id))
    .map((c) => {
      const [a, z] = [c.stops[0]!, c.stops[1]!];
      return `<line x1="${num(a.x)}" y1="${num(a.y)}" x2="${num(z.x)}" y2="${num(z.y)}" stroke="${CONNECTION_STYLE[c.kind].color}" stroke-width="${stroke}" stroke-dasharray="${num(0.2)} ${num(0.16)}" opacity="0.7"/>`;
    });

  const r = MARKER_RADIUS;
  const markers = stopsOnFloor(project.connections, floor.id).map(({ connection, stop, index }) => {
    const style = CONNECTION_STYLE[connection.kind];
    return (
      `<g data-connection-id="${escapeXml(connection.id)}" data-kind="${connection.kind}" data-name="${escapeXml(connection.name)}" ` +
      `transform="translate(${num(stop.x)} ${num(stop.y)})">` +
      `<title>${escapeXml(connection.name)}</title>` +
      `<circle r="${r}" fill="${style.color}" stroke="${canvasTheme.background}" stroke-width="${stroke}"/>` +
      `<text font-size="${num(r * 1.2)}" font-weight="bold" text-anchor="middle" dominant-baseline="central" fill="${canvasTheme.background}">${style.glyph}</text>` +
      `<text x="${num(r + 0.15)}" font-size="${num(r * 1.15)}" dominant-baseline="central" fill="${style.color}">${escapeXml(stopLabel(connection, index, floorNames))}</text>` +
      `</g>`
    );
  });

  const title = options.title
    ? `<text x="${num(b.minX + 0.4)}" y="${num(b.minY + 0.4)}" font-size="0.55" dominant-baseline="hanging" fill="#e4e7ec">${escapeXml(options.title)}</text>`
    : '';

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
      `viewBox="${num(b.minX)} ${num(b.minY)} ${num(b.maxX - b.minX)} ${num(b.maxY - b.minY)}" ` +
      `font-family="${FONT}" data-floor-id="${escapeXml(floor.id)}" data-floor-name="${escapeXml(floor.name)}" data-level="${floor.level}">`,
    `<rect x="${num(b.minX)}" y="${num(b.minY)}" width="${num(b.maxX - b.minX)}" height="${num(b.maxY - b.minY)}" fill="${canvasTheme.background}"/>`,
    defs.length > 0 ? `<defs>${defs.join('')}</defs>` : '',
    options.grid ? gridLines(project, b, px) : '',
    `<g id="objects">${objects.join('')}</g>`,
    routes.length > 0 ? `<g id="routes">${routes.join('')}</g>` : '',
    `<g id="connections">${links.join('')}${markers.join('')}</g>`,
    annotations,
    title,
    `</svg>`,
    '',
  ]
    .filter((part) => part !== '')
    .join('\n');
}

/** File name without extension: "Tower-B1F", unsafe characters replaced. */
export function exportFileName(projectName: string, floorName: string | null, fallbackProjectName: string): string {
  const safe = (s: string) => s.trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').replace(/\s+/g, ' ');
  const base = safe(projectName) || safe(fallbackProjectName) || 'levelcraft';
  return floorName === null ? base : `${base}-${safe(floorName) || 'floor'}`;
}
