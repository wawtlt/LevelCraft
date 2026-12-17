import { describe, expect, it } from 'vitest';
import { distanceToSegment, linkSegment, rectEdgePoint, textWidthEm, wrapText } from '../geometry/linkGeometry';
import { pruneItems, removeItems, translateItems } from './edit';
import { addFloor, duplicateFloor, removeFloor } from './floors';
import {
  addLink,
  addNote,
  changeLinkType,
  createLink,
  createNote,
  duplicateNote,
  LINK_TYPE_DEFAULTS,
  linkEndInfo,
  linksOf,
  NOTE_TITLE_HEIGHT,
  noteCategories,
  NoteError,
  noteRect,
  removeLinks,
  reverseLink,
  updateLink,
  updateNote,
} from './notes';
import { addObject, createProject } from './project';
import { parseProject, SCHEMA_VERSION, type Project } from './schema';
import { loadProjectData } from './serialization';

function counter(prefix: string) {
  let n = 0;
  return () => `${prefix}${++n}`;
}

/** Ground floor with a camera and a power panel, a note linked to both. */
function setup(): { project: Project; g: string } {
  let project = createProject({ name: 'T', newId: counter('p') });
  const g = project.floors[0]!.id;
  for (const [id, x] of [['camera', 2], ['power', 10]] as const) {
    project = addObject(project, {
      id,
      floorId: g,
      kind: 'rect',
      name: id === 'camera' ? 'Camera' : 'Power panel',
      x,
      y: 2,
      width: 2,
      height: 2,
      rotation: 0,
      fill: '#4c8dff',
      properties: {},
    });
  }
  project = addNote(project, createNote({ floorId: g, x: 6, y: 8, title: 'Camera gimmick', body: 'Stops in a blackout.' }, () => 'note'));
  project = addLink(project, createLink({ kind: 'object', id: 'camera' }, { kind: 'note', id: 'note' }, 'relation', () => 'l1'));
  project = addLink(project, createLink({ kind: 'object', id: 'power' }, { kind: 'object', id: 'camera' }, 'trigger', () => 'l2'));
  return { project, g };
}

function expectValid(project: Project) {
  const result = parseProject(project);
  expect(result.ok ? [] : result.errors).toEqual([]);
}

describe('notes', () => {
  it('creates, edits and duplicates notes', () => {
    let { project } = setup();
    expectValid(project);
    project = updateNote(project, 'note', { title: 'Camera', category: 'Gimmick', color: '#ef4444', collapsed: true });
    expect(project.notes[0]).toMatchObject({ title: 'Camera', category: 'Gimmick', color: '#ef4444', collapsed: true });
    const copy = duplicateNote(project, 'note', { offset: 1, newId: () => 'note2' });
    expect(copy.note).toMatchObject({ id: 'note2', x: 7, y: 9, title: 'Camera' });
    // Links are not copied.
    expect(linksOf(copy.project, { kind: 'note', id: 'note2' })).toEqual([]);
    expect(noteCategories(copy.project)).toEqual(['Gimmick']);
    expectValid(copy.project);
  });

  it('rejects invalid notes', () => {
    const { project, g } = setup();
    expect(() => updateNote(project, 'note', { width: 0 })).toThrow(NoteError);
    expect(() => updateNote(project, 'missing', { title: 'x' })).toThrow(NoteError);
    expect(() => addNote(project, createNote({ floorId: 'nowhere', x: 0, y: 0, title: 'x' }))).toThrow(NoteError);
    expect(() => addNote(project, createNote({ floorId: g, x: 0, y: 0, title: 'x' }, () => 'camera'))).toThrow(NoteError);
  });

  it('a collapsed note occupies only its title bar', () => {
    const note = createNote({ floorId: 'g', x: 0, y: 0, title: 't', height: 4 });
    expect(noteRect(note)).toEqual({ x: 0, y: 0, width: 6, height: 4, rotation: 0 });
    expect(noteRect({ ...note, collapsed: true })).toEqual({ x: 0, y: -2 + NOTE_TITLE_HEIGHT / 2, width: 6, height: NOTE_TITLE_HEIGHT, rotation: 0 });
  });
});

describe('links', () => {
  it('connects objects and notes in any combination', () => {
    let { project } = setup();
    project = addNote(project, createNote({ floorId: project.floors[0]!.id, x: 0, y: 12, title: 'Other' }, () => 'note2'));
    project = addLink(project, createLink({ kind: 'note', id: 'note' }, { kind: 'note', id: 'note2' }, 'dependency', () => 'l3'));
    expect(project.links.map((l) => `${l.from.kind}-${l.to.kind}`)).toEqual(['object-note', 'object-object', 'note-note']);
    expect(linksOf(project, { kind: 'note', id: 'note' }).map((x) => x.other.id)).toEqual(['camera', 'note2']);
    expectValid(project);
  });

  it('rejects links to missing items and to the same item', () => {
    const { project } = setup();
    expect(() => addLink(project, createLink({ kind: 'object', id: 'camera' }, { kind: 'note', id: 'missing' }))).toThrow(NoteError);
    expect(() => addLink(project, createLink({ kind: 'object', id: 'camera' }, { kind: 'object', id: 'camera' }))).toThrow(NoteError);
    expect(() => addLink(project, createLink({ kind: 'note', id: 'camera' }, { kind: 'object', id: 'power' }))).toThrow(NoteError);
  });

  it('edits link information and direction', () => {
    let { project } = setup();
    project = updateLink(project, 'l1', { label: 'watches', description: 'Alarm', style: 'dashed', arrow: true, color: '#ffffff' });
    expect(project.links[0]).toMatchObject({ label: 'watches', description: 'Alarm', style: 'dashed', arrow: true, color: '#ffffff' });
    expect(() => updateLink(project, 'l1', { color: 'red' })).toThrow(NoteError);
    project = reverseLink(project, 'l2');
    expect(project.links[1]).toMatchObject({ from: { id: 'camera' }, to: { id: 'power' } });
    project = removeLinks(project, ['l1']);
    expect(project.links.map((l) => l.id)).toEqual(['l2']);
  });

  it('changing the type updates the look only where it was still the default', () => {
    let { project } = setup();
    project = changeLinkType(project, 'l1', 'route');
    expect(project.links[0]).toMatchObject({ type: 'route', ...LINK_TYPE_DEFAULTS.route });
    project = updateLink(project, 'l1', { color: '#ffffff' });
    project = changeLinkType(project, 'l1', 'dependency');
    expect(project.links[0]).toMatchObject({ type: 'dependency', color: '#ffffff', style: 'dashed', arrow: true });
  });

  it('describes link ends', () => {
    const { project, g } = setup();
    expect(linkEndInfo(project, { kind: 'object', id: 'power' })).toMatchObject({ floorId: g, name: 'Power panel', rect: { x: 10, y: 2 } });
    expect(linkEndInfo(project, { kind: 'note', id: 'note' })).toMatchObject({ name: 'Camera gimmick', rect: { x: 6, y: 8 } });
    expect(linkEndInfo(project, { kind: 'note', id: 'missing' })).toBeNull();
  });
});

describe('referential integrity', () => {
  it('deleting an object or note deletes its links', () => {
    const { project } = setup();
    const withoutCamera = removeItems(project, { objectIds: ['camera'], stops: [] });
    expect(withoutCamera.links).toEqual([]);
    const withoutNote = removeItems(project, { objectIds: [], stops: [], noteIds: ['note'] });
    expect(withoutNote.links.map((l) => l.id)).toEqual(['l2']);
    expect(removeItems(project, { objectIds: [], stops: [], linkIds: ['l2'] }).links.map((l) => l.id)).toEqual(['l1']);
    expectValid(withoutCamera);
    expectValid(withoutNote);
  });

  it('moving items carries notes; links follow by reference', () => {
    const { project } = setup();
    const moved = translateItems(project, { objectIds: ['camera'], stops: [], noteIds: ['note'] }, 1, -1);
    expect(moved.notes[0]).toMatchObject({ x: 7, y: 7 });
    expect(linkEndInfo(moved, { kind: 'object', id: 'camera' })?.rect).toMatchObject({ x: 3, y: 1 });
    expect(moved.links).toBe(project.links);
  });

  it('removing a floor removes its notes and every link touching its items', () => {
    let { project, g } = setup();
    const above = addFloor(project, 'above', counter('f'));
    project = addLink(above.project, createLink({ kind: 'object', id: 'power' }, { kind: 'note', id: 'note' }, 'relation', () => 'l3'));
    project = addNote(project, createNote({ floorId: above.floor.id, x: 0, y: 0, title: 'Upstairs' }, () => 'up'));
    project = addLink(project, createLink({ kind: 'note', id: 'up' }, { kind: 'object', id: 'camera' }, 'relation', () => 'cross'));
    const removed = removeFloor(project, g);
    expect(removed.notes.map((n) => n.id)).toEqual(['up']);
    expect(removed.links).toEqual([]);
    expectValid(removed);
  });

  it('duplicating a floor copies notes and the links between copied items', () => {
    let { project, g } = setup();
    const above = addFloor(project, 'above', counter('f'));
    project = addNote(above.project, createNote({ floorId: above.floor.id, x: 0, y: 0, title: 'Upstairs' }, () => 'up'));
    project = addLink(project, createLink({ kind: 'note', id: 'up' }, { kind: 'object', id: 'camera' }, 'relation', () => 'cross'));
    const result = duplicateFloor(project, g, { copyName: (n) => `${n} copy`, newId: counter('c') });
    const copy = result.floor.id;
    expect(result.project.notes.filter((n) => n.floorId === copy)).toHaveLength(1);
    // l1 and l2 are copied; the link to the other floor is not.
    expect(result.project.links).toHaveLength(5);
    const copiedIds = new Set([...result.project.objects, ...result.project.notes].filter((i) => i.floorId === copy).map((i) => i.id));
    const copiedLinks = result.project.links.slice(3);
    expect(copiedLinks.every((l) => copiedIds.has(l.from.id) && copiedIds.has(l.to.id))).toBe(true);
    expectValid(result.project);
  });

  it('the selection keeps links with at least one end on the floor', () => {
    const { project, g } = setup();
    const selection = { objectIds: [], stops: [], noteIds: ['note', 'gone'], linkIds: ['l1', 'missing'] };
    expect(pruneItems(project, selection, g)).toEqual({ objectIds: [], stops: [], noteIds: ['note'], linkIds: ['l1'] });
    expect(pruneItems(project, selection, 'other')).toEqual({ objectIds: [], stops: [], noteIds: [], linkIds: [] });
  });

  it('the schema rejects dangling and self links', () => {
    const { project } = setup();
    expect(parseProject({ ...project, notes: [] })).toMatchObject({ ok: false, errors: [expect.stringMatching(/unknown note/)] });
    const self = { ...project.links[0]!, id: 'self', to: { kind: 'object' as const, id: 'camera' } };
    expect(parseProject({ ...project, links: [self] })).toMatchObject({ ok: false, errors: [expect.stringMatching(/itself/)] });
  });
});

describe('migration v2 → v3', () => {
  it('adds empty notes and links; v1 files are migrated all the way', () => {
    const { project } = setup();
    const { notes: _n, links: _l, ...v2 } = { ...project, schemaVersion: 2 };
    const result = loadProjectData(v2);
    expect(result).toMatchObject({ ok: true, migratedFrom: 2 });
    if (result.ok) expect(result.project).toMatchObject({ schemaVersion: SCHEMA_VERSION, notes: [], links: [] });
    const { assets: _a, ...v1 } = { ...v2, schemaVersion: 1 };
    expect(loadProjectData(v1)).toMatchObject({ ok: true, migratedFrom: 1, project: { assets: [], notes: [], links: [] } });
  });
});

describe('link geometry', () => {
  const box = (x: number, y: number, rotation = 0) => ({ x, y, width: 2, height: 2, rotation });

  it('finds the edge point towards a target, respecting rotation', () => {
    expect(rectEdgePoint(box(0, 0), { x: 10, y: 0 })).toEqual({ x: 1, y: 0 });
    expect(rectEdgePoint(box(0, 0), { x: 0, y: -5 })).toEqual({ x: 0, y: -1 });
    const diagonal = rectEdgePoint(box(0, 0, 45), { x: 10, y: 0 });
    expect(diagonal.x).toBeCloseTo(Math.SQRT2);
    expect(diagonal.y).toBeCloseTo(0);
  });

  it('draws links from edge to edge, center to center when overlapping', () => {
    expect(linkSegment(box(0, 0), box(10, 0))).toEqual({ start: { x: 1, y: 0 }, end: { x: 9, y: 0 } });
    expect(linkSegment(box(0, 0), box(0.5, 0))).toEqual({ start: { x: 0, y: 0 }, end: { x: 0.5, y: 0 } });
  });

  it('measures the distance to a segment', () => {
    expect(distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(distanceToSegment({ x: -4, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: 1, y: 1 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBeCloseTo(Math.SQRT2);
  });

  it('wraps latin and CJK text', () => {
    expect(textWidthEm('ab')).toBeCloseTo(1.1);
    expect(textWidthEm('監視')).toBe(2);
    expect(wrapText('the quick brown fox', 6)).toEqual(['the quick', 'brown fox']);
    expect(wrapText('監視カメラのギミック', 4)).toEqual(['監視カメ', 'ラのギミ', 'ック']);
    expect(wrapText('a\n\nb', 10)).toEqual(['a', '', 'b']);
  });
});
