import type { Point } from '../geometry/types';
import { createId, type IdGenerator } from './project';
import {
  LinkSchema,
  NoteSchema,
  type LineStyle,
  type Link,
  type LinkEnd,
  type LinkType,
  type MapObject,
  type Note,
  type Project,
} from './schema';

/**
 * Notes and link lines (gimmick design). Pure operations: they return a new project, validate
 * what they write and keep links pointing at existing objects / notes.
 */

export class NoteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoteError';
  }
}

/** Height of a note's title bar, in map units (also the height of a collapsed note). */
export const NOTE_TITLE_HEIGHT = 0.8;
export const DEFAULT_NOTE_SIZE = { width: 6, height: 3.5 } as const;
export const DEFAULT_NOTE_COLOR = '#f5c542';
export const NOTE_COLORS = ['#f5c542', '#f97316', '#ef4444', '#ec4899', '#a78bfa', '#4c8dff', '#22d3ee', '#34d399'] as const;

/** Look of a new link line of each type. */
export const LINK_TYPE_DEFAULTS: Record<LinkType, { color: string; style: LineStyle; arrow: boolean }> = {
  relation: { color: '#94a3b8', style: 'solid', arrow: false },
  trigger: { color: '#f59e0b', style: 'solid', arrow: true },
  dependency: { color: '#a78bfa', style: 'dashed', arrow: true },
  eventFlow: { color: '#38bdf8', style: 'solid', arrow: true },
  route: { color: '#34d399', style: 'dotted', arrow: true },
  custom: { color: '#f472b6', style: 'solid', arrow: true },
};

export const sameEnd = (a: LinkEnd, b: LinkEnd) => a.kind === b.kind && a.id === b.id;

function valid<T>(schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } } }, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new NoteError(result.error.issues.map((i) => i.message).join('; '));
  return result.data;
}

function findNote(project: Project, noteId: string): Note {
  const note = project.notes.find((n) => n.id === noteId);
  if (!note) throw new NoteError(`Unknown note "${noteId}"`);
  return note;
}

// ---- notes ----------------------------------------------------------------------------

export function createNote(
  init: Pick<Note, 'floorId' | 'x' | 'y' | 'title'> & Partial<Note>,
  newId: IdGenerator = createId,
): Note {
  return valid(NoteSchema, {
    id: newId(),
    width: DEFAULT_NOTE_SIZE.width,
    height: DEFAULT_NOTE_SIZE.height,
    body: '',
    color: DEFAULT_NOTE_COLOR,
    category: '',
    collapsed: false,
    ...init,
  });
}

export function addNote(project: Project, note: Note): Project {
  if (project.notes.some((n) => n.id === note.id) || project.objects.some((o) => o.id === note.id)) {
    throw new NoteError(`Duplicate id "${note.id}"`);
  }
  if (!project.floors.some((f) => f.id === note.floorId)) throw new NoteError(`Unknown floor "${note.floorId}"`);
  return { ...project, notes: [...project.notes, valid(NoteSchema, note)] };
}

export type NotePatch = Partial<Omit<Note, 'id' | 'floorId'>>;

export function updateNote(project: Project, noteId: string, patch: NotePatch): Project {
  const updated = valid(NoteSchema, { ...findNote(project, noteId), ...patch });
  return { ...project, notes: project.notes.map((n) => (n.id === noteId ? updated : n)) };
}

/** Copies a note next to the original (links are not copied). */
export function duplicateNote(
  project: Project,
  noteId: string,
  options: { offset: number; newId?: IdGenerator },
): { project: Project; note: Note } {
  const source = findNote(project, noteId);
  const note: Note = { ...source, id: (options.newId ?? createId)(), x: source.x + options.offset, y: source.y + options.offset };
  return { project: addNote(project, note), note };
}

/** The rectangle a note occupies on the map: only the title bar when collapsed. */
export function noteRect(note: Note): { x: number; y: number; width: number; height: number; rotation: number } {
  if (!note.collapsed) return { x: note.x, y: note.y, width: note.width, height: note.height, rotation: 0 };
  const height = Math.min(NOTE_TITLE_HEIGHT, note.height);
  return { x: note.x, y: note.y - note.height / 2 + height / 2, width: note.width, height, rotation: 0 };
}

/** Category names in use, sorted, without the empty one. */
export function noteCategories(project: Project): string[] {
  return [...new Set(project.notes.map((n) => n.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

// ---- links ----------------------------------------------------------------------------

export interface LinkEndInfo {
  end: LinkEnd;
  floorId: string;
  name: string;
  /** Occupied rectangle (object: its rotated box, note: noteRect). */
  rect: { x: number; y: number; width: number; height: number; rotation: number };
}

/** Where a link end is and what it is called; null when it does not exist. */
export function linkEndInfo(project: Project, end: LinkEnd): LinkEndInfo | null {
  if (end.kind === 'object') {
    const object: MapObject | undefined = project.objects.find((o) => o.id === end.id);
    return object ? { end, floorId: object.floorId, name: object.name, rect: object } : null;
  }
  const note = project.notes.find((n) => n.id === end.id);
  return note ? { end, floorId: note.floorId, name: note.title, rect: noteRect(note) } : null;
}

export function createLink(
  from: LinkEnd,
  to: LinkEnd,
  type: LinkType = 'relation',
  newId: IdGenerator = createId,
): Link {
  return { id: newId(), from, to, type, label: '', description: '', ...LINK_TYPE_DEFAULTS[type] };
}

function assertEnd(project: Project, end: LinkEnd) {
  if (!linkEndInfo(project, end)) throw new NoteError(`Unknown ${end.kind} "${end.id}"`);
}

export function addLink(project: Project, link: Link): Project {
  if (project.links.some((l) => l.id === link.id)) throw new NoteError(`Duplicate link "${link.id}"`);
  assertEnd(project, link.from);
  assertEnd(project, link.to);
  if (sameEnd(link.from, link.to)) throw new NoteError('A link cannot connect an item to itself');
  return { ...project, links: [...project.links, valid(LinkSchema, link)] };
}

export type LinkPatch = Partial<Pick<Link, 'type' | 'label' | 'description' | 'color' | 'style' | 'arrow'>>;

export function updateLink(project: Project, linkId: string, patch: LinkPatch): Project {
  const current = project.links.find((l) => l.id === linkId);
  if (!current) throw new NoteError(`Unknown link "${linkId}"`);
  const updated = valid(LinkSchema, { ...current, ...patch });
  return { ...project, links: project.links.map((l) => (l.id === linkId ? updated : l)) };
}

/**
 * Changes the type of a link. Look settings that still have the old type's default follow the
 * new type; ones the user changed are kept.
 */
export function changeLinkType(project: Project, linkId: string, type: LinkType): Project {
  const current = project.links.find((l) => l.id === linkId);
  if (!current) throw new NoteError(`Unknown link "${linkId}"`);
  const before = LINK_TYPE_DEFAULTS[current.type];
  const after = LINK_TYPE_DEFAULTS[type];
  return updateLink(project, linkId, {
    type,
    color: current.color === before.color ? after.color : current.color,
    style: current.style === before.style ? after.style : current.style,
    arrow: current.arrow === before.arrow ? after.arrow : current.arrow,
  });
}

/** Swaps the direction (from ↔ to). */
export function reverseLink(project: Project, linkId: string): Project {
  return {
    ...project,
    links: project.links.map((l) => (l.id === linkId ? { ...l, from: l.to, to: l.from } : l)),
  };
}

export function removeLinks(project: Project, linkIds: readonly string[]): Project {
  if (linkIds.length === 0) return project;
  const ids = new Set(linkIds);
  return { ...project, links: project.links.filter((l) => !ids.has(l.id)) };
}

/** Links touching an item, with the item's role in each. */
export function linksOf(project: Project, end: LinkEnd): Array<{ link: Link; other: LinkEnd }> {
  return project.links.flatMap((link) =>
    sameEnd(link.from, end) ? [{ link, other: link.to }] : sameEnd(link.to, end) ? [{ link, other: link.from }] : [],
  );
}

/** Drops links whose ends no longer exist (after objects / notes / floors were removed). */
export function dropDanglingLinks(project: Project): Project {
  const objectIds = new Set(project.objects.map((o) => o.id));
  const noteIds = new Set(project.notes.map((n) => n.id));
  const exists = (end: LinkEnd) => (end.kind === 'object' ? objectIds : noteIds).has(end.id);
  const links = project.links.filter((l) => exists(l.from) && exists(l.to));
  return links.length === project.links.length ? project : { ...project, links };
}

/** Center of a link end (for focusing the view on it). */
export function linkEndCenter(project: Project, end: LinkEnd): Point | null {
  const info = linkEndInfo(project, end);
  return info ? { x: info.rect.x, y: info.rect.y } : null;
}
