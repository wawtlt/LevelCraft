import { describe, expect, it } from 'vitest';
import { addConnection } from '@/core/model/connections';
import { addFloor } from '@/core/model/floors';
import { addObject, createProject } from '@/core/model/project';
import type { Project } from '@/core/model/schema';
import { escapeXml, exportFileName, exportPixelSize, num, projectExportBounds, renderFloorSvg } from './svg';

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
