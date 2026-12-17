import { describe, expect, it } from 'vitest';
import { addConnection } from '@/core/model/connections';
import { addFloor } from '@/core/model/floors';
import { addAsset, setObjectImage } from '@/core/model/assets';
import { addLink, addNote, createLink, createNote } from '@/core/model/notes';
import { addObjectType, createObjectType, setObjectsType } from '@/core/model/objectTypes';
import { addRoute, createRoute } from '@/core/model/routes';
import { mapIconPath } from '@/features/objectTypes/mapIcons';
import { addObject, createProject } from '@/core/model/project';
import type { Project } from '@/core/model/schema';
import { escapeXml, exportFileName, exportPixelSize, floorImageBlobIds, num, projectExportBounds, renderFloorSvg } from './svg';

function sample(): { project: Project; g: string; f2: string } {
  let n = 0;
  const newId = () => `id-${++n}`;
  let project = createProject({ name: 'T', newId });
  project = addFloor(project, 'above', newId).project;
  const g = project.floors.find((f) => f.level === 0)!.id;
  const f2 = project.floors.find((f) => f.level === 1)!.id;
  project = addObject(project, {
    id: 'hall',
    floorId: g,
    kind: 'rect',
    name: 'Hall <A & B>',
    x: 3,
    y: 2,
    width: 4,
    height: 2,
    rotation: 90,
    fill: '#ff0000',
    properties: {},
  });
  project = addConnection(project, {
    id: 'st',
    kind: 'stairs',
    name: 'Stairs',
    oneWay: false,
    stops: [
      { floorId: g, x: 8.5, y: 1 },
      { floorId: f2, x: 8.5, y: 1 },
    ],
    properties: {},
  });
  return { project, g, f2 };
}

describe('projectExportBounds', () => {
  it('covers all floors with padding, expanded to whole grid cells', () => {
    const { project } = sample();
    // Rotated hall spans x 2..4, y 0..4; the stop is at (8.5, 1).
    expect(projectExportBounds(project, 2)).toEqual({ minX: 0, minY: -2, maxX: 11, maxY: 6 });
  });

  it('falls back to a default frame for empty projects', () => {
    const empty = createProject({ name: '', newId: () => 'x' });
    expect(projectExportBounds(empty)).toEqual({ minX: 0, minY: 0, maxX: 20, maxY: 12 });
  });
});

describe('renderFloorSvg', () => {
  it('draws only the given floor in map units, with escaped data attributes', () => {
    const { project, g, f2 } = sample();
    const bounds = projectExportBounds(project, 2);
    const svg = renderFloorSvg(project, { floorId: g, bounds, grid: false, title: 'T — 1F' });
    expect(svg).toContain('viewBox="0 -2 11 8"');
    expect(svg).toContain('width="352" height="256"');
    expect(svg).toContain('data-name="Hall &lt;A &amp; B&gt;"');
    expect(svg).toContain('transform="translate(3 2) rotate(90)"');
    expect(svg).toContain('<rect x="-2" y="-1" width="4" height="2"');
    expect(svg).toContain('↔ 2F');
    expect(svg).not.toContain('id="grid"');

    const upstairs = renderFloorSvg(project, { floorId: f2, bounds, grid: true, title: '' });
    expect(upstairs).not.toContain('data-id="hall"');
    expect(upstairs).toContain('↔ 1F');
    expect(upstairs).toContain('id="grid"');
  });

  it('throws for unknown floors', () => {
    const { project } = sample();
    expect(() => renderFloorSvg(project, { floorId: 'nope', bounds: projectExportBounds(project), grid: false, title: '' })).toThrow();
  });
});

describe('helpers', () => {
  it('formats numbers compactly', () => {
    expect(num(1 / 3)).toBe('0.3333');
    expect(num(-0)).toBe('0');
    expect(num(2)).toBe('2');
  });

  it('escapes XML', () => {
    expect(escapeXml(`<"a" & 'b'>`)).toBe('&lt;&quot;a&quot; &amp; &apos;b&apos;&gt;');
  });

  it('computes pixel sizes', () => {
    expect(exportPixelSize({ minX: 0, minY: 0, maxX: 10, maxY: 5 }, 64)).toEqual({ width: 640, height: 320 });
  });

  it('builds safe file names', () => {
    expect(exportFileName('My: Tower', 'B1F', 'Untitled')).toBe('My_ Tower-B1F');
    expect(exportFileName('  ', '1F', 'Untitled')).toBe('Untitled-1F');
    expect(exportFileName('Tower', null, 'Untitled')).toBe('Tower');
  });
});

/** Two objects on the ground floor. */
function sampleProject(): Project {
  const { project, g } = sample();
  return addObject(project, {
    id: 'room',
    floorId: g,
    kind: 'rect',
    name: 'Room',
    x: -2,
    y: 0,
    width: 2,
    height: 2,
    rotation: 0,
    fill: '#00ff00',
    properties: {},
  });
}

describe('pictures in SVG export', () => {
  const pixel = 'data:image/png;base64,iVBORw0KGgo=';
  const pictured = () => {
    let project = addAsset(sampleProject(), {
      id: 'tree',
      name: 'Tree',
      blobId: 'blob-1',
      mimeType: 'image/png',
      width: 16,
      height: 16,
      pixelated: true,
      category: '',
      tags: [],
      favorite: false,
      hash: '',
    });
    const [first, second] = project.objects.filter((o) => o.floorId === project.objects[0]!.floorId);
    project = setObjectImage(project, first!.id, { assetId: 'tree', rotation: 90, opacity: 0.5 });
    return setObjectImage(project, second!.id, { assetId: 'tree', clip: false });
  };
  const render = (view: 'shapes' | 'pixel' | 'combined', images: Record<string, string> = { 'blob-1': pixel }) => {
    const project = pictured();
    return renderFloorSvg(project, {
      floorId: project.objects[0]!.floorId,
      bounds: projectExportBounds(project),
      grid: false,
      title: '',
      view,
      images,
    });
  };

  it('embeds each picture once and places it per object', () => {
    const svg = render('combined');
    expect(svg.match(/<symbol /g)).toHaveLength(1);
    expect(svg.match(/data:image\/png/g)).toHaveLength(1);
    expect(svg.match(/<use href="#lc-image-1"/g)).toHaveLength(2);
    expect(svg).toContain('image-rendering:pixelated');
    expect(svg).toContain('rotate(90)');
    expect(svg).toContain('opacity="0.5"');
    // Only the clipped picture gets a clip path.
    expect(svg.match(/<clipPath /g)).toHaveLength(1);
    // Combined: outlines without fill on pictured objects.
    expect(svg).toContain('fill="none"');
  });

  it('pixel view drops the shapes of pictured objects; shapes view ignores pictures', () => {
    expect(render('pixel')).not.toMatch(/<rect [^>]*stroke-width/);
    const shapes = render('shapes');
    expect(shapes).not.toContain('<use');
    expect(shapes).not.toContain('<defs>');
  });

  it('falls back to shapes when the picture data is missing', () => {
    const svg = render('pixel', {});
    expect(svg).not.toContain('<use');
    expect(svg.match(/fill-opacity/g)).toHaveLength(2);
  });

  it('lists the blobs a floor needs', () => {
    const project = pictured();
    expect(floorImageBlobIds(project, project.objects[0]!.floorId)).toEqual(['blob-1']);
  });
});

describe('notes and link lines in SVG export', () => {
  const annotated = () => {
    const { project, g, f2 } = sample();
    let next = addNote(project, createNote({ floorId: g, x: 10, y: 2, title: 'Camera <gimmick>', body: 'Line one\nLine two', category: 'Spec' }, () => 'n1'));
    next = addNote(next, createNote({ floorId: f2, x: 0, y: 0, title: 'Upstairs' }, () => 'n2'));
    next = addLink(next, { ...createLink({ kind: 'object', id: 'hall' }, { kind: 'note', id: 'n1' }, 'trigger', () => 'l1'), description: 'Alarm' });
    next = addLink(next, createLink({ kind: 'note', id: 'n1' }, { kind: 'note', id: 'n2' }, 'relation', () => 'l2'));
    return { project: next, g };
  };
  const render = (annotations: boolean) => {
    const { project, g } = annotated();
    return renderFloorSvg(project, {
      floorId: g,
      bounds: projectExportBounds(project, undefined, { notes: annotations }),
      grid: false,
      title: '',
      annotations,
      linkTypeLabel: (link) => `type:${link.type}`,
    });
  };

  it('draws notes with escaped text, wrapped body and data attributes', () => {
    const svg = render(true);
    expect(svg).toContain('data-note-id="n1"');
    expect(svg).toContain('Camera &lt;gimmick&gt;');
    expect(svg).toContain('>Spec</text>');
    expect(svg.match(/<tspan /g)).toHaveLength(2);
    // Only the notes of the exported floor.
    expect(svg).not.toContain('data-note-id="n2"');
  });

  it('draws link lines with arrows, labels, descriptions and far ends', () => {
    const svg = render(true);
    expect(svg).toContain('data-link-id="l1" data-type="trigger" data-from="object:hall" data-to="note:n1"');
    expect(svg).toContain('marker-end="url(#lc-arrow-1)"');
    expect(svg).toContain('<desc>Alarm</desc>');
    expect(svg).toContain('type:trigger');
    // l2 goes to the floor above: dimmed, with a named far end.
    expect(svg).toMatch(/data-link-id="l2"[^>]*opacity="0.65"/);
    expect(svg).toContain('Upstairs (');
  });

  it('leaves notes and links out unless asked, and frames notes only when included', () => {
    const svg = render(false);
    expect(svg).not.toContain('data-note-id');
    expect(svg).not.toContain('data-link-id');
    const { project } = annotated();
    expect(projectExportBounds(project, 0, { notes: true }).maxX).toBeGreaterThan(projectExportBounds(project, 0).maxX);
  });
});

describe('object types in SVG export', () => {
  it('draws markers, areas, icons and sequence numbers, with type data attributes', () => {
    const { project, g } = sample();
    let next = addObjectType(
      project,
      createObjectType(
        {
          name: 'Checkpoint',
          shape: 'marker',
          icon: 'flag',
          color: '#facc15',
          fields: [{ key: 'order', label: 'Order', kind: 'number', options: [], default: 1, sequence: true }],
        },
        () => 'cp',
      ),
    );
    next = addObjectType(next, createObjectType({ name: 'Danger', shape: 'zone', icon: 'warning', color: '#ef4444' }, () => 'dz'));
    next = setObjectsType(next, ['hall'], 'cp');
    next = addObject(next, { ...next.objects[0]!, id: 'zone', name: 'Zone', typeId: undefined, properties: {} });
    next = setObjectsType(next, ['zone'], 'dz');
    const svg = renderFloorSvg(next, { floorId: g, bounds: projectExportBounds(next), grid: false, title: '' });
    expect(svg).toContain('data-type-id="cp" data-type="Checkpoint"');
    expect(svg).toMatch(/<ellipse rx=/);
    expect(svg).toContain(`d="${mapIconPath('flag')}"`);
    expect(svg).toMatch(/font-weight="bold"[^>]*>1<\/text>/);
    expect(svg).toContain('data-type-id="dz"');
    expect(svg).toMatch(/data-type-id="dz"[^]*stroke-dasharray=/);
  });
});

describe('routes in SVG export', () => {
  it('draws routes with direction arrows and widens the frame to include them', () => {
    const { project, g } = sample();
    const next = addRoute(
      project,
      createRoute({ floorId: g, name: 'Lap <1>', kind: 'racingLine', points: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 20 }] }, () => 'lap'),
    );
    const bounds = projectExportBounds(next);
    expect(bounds.maxX).toBeGreaterThanOrEqual(30);
    const svg = renderFloorSvg(next, { floorId: g, bounds, grid: false, title: '' });
    expect(svg).toContain('<g id="routes"><g data-route-id="lap" data-kind="racingLine" data-name="Lap &lt;1&gt;" data-closed="true">');
    expect(svg).toMatch(/<polygon points="0,0 30,0 30,20" fill="none" stroke="#facc15"/);
    expect(svg.match(/class="arrow"/g)).toHaveLength(3);
  });
});
