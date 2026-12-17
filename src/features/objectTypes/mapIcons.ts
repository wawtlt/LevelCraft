/**
 * Map icons for object types: 24×24 stroke paths (round caps), drawn on the canvas (Konva
 * Path), in SVG export and in the UI. Object types store the id; an unknown id draws nothing,
 * so files from newer versions with more icons still open.
 */
export const MAP_ICONS = {
  user: 'M12 4a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM5 20c0-3.9 3.1-6 7-6s7 2.1 7 6',
  users: 'M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M16 5.5a3 3 0 0 1 0 5.5M18 14c2 .6 3 2.2 3 5',
  skull: 'M12 3c-4.4 0-7 3-7 6.8 0 2.4 1.2 4 3 5V19h8v-4.2c1.8-1 3-2.6 3-5C19 6 16.4 3 12 3zM9 11h.01M15 11h.01M10 19v2M14 19v2',
  crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5zM5 19h14',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  bomb: 'M10.5 8a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15 9l2-2M17 7l1.5-1.5M19 3v1.5M21 5h-1.5',
  crosshair: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 2v5M12 17v5M2 12h5M17 12h5',
  shield: 'M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z',
  door: 'M6 21V4h12v17M4 21h16M14.5 12.5h.01',
  window: 'M4 5h16v14H4zM12 5v14M4 12h16',
  stairs: 'M4 20h5v-5h5v-5h5V5h2M4 20v-1',
  eyeOff: 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6',
  arrowUp: 'M12 20V5M6 11l6-6 6 6',
  arrowDown: 'M12 4v15M6 13l6 6 6-6',
  warning: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  check: 'M5 12.5l4.5 4.5L19 7',
  box: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9',
  exit: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10',
  star: 'M12 3l2.8 5.8 6.2.9-4.5 4.4 1 6.3L12 17.5 6.5 20.4l1-6.3L3 9.7l6.2-.9z',
  play: 'M7 4l13 8-13 8z',
  finish: 'M5 21V4M5 4h14v9H5M9 4v9M13 4v9M17 4v9M5 8.5h14',
  pin: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11zM12 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  dot: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  wrench: 'M14.5 4a5 5 0 0 0-4.6 6.9L3.5 17.3l3.2 3.2 6.4-6.4A5 5 0 0 0 20 9.5l-3 3-3.5-1-1-3.5 3-3a5 5 0 0 0-1-.9z',
  refresh: 'M20 11a8 8 0 0 0-14.6-4.5M4 4v3h3M4 13a8 8 0 0 0 14.6 4.5M20 20v-3h-3',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  shortcut: 'M4 20c0-8 4-12 12-12h4M16 4l4 4-4 4',
  barrier: 'M3 9h18v6H3zM7 9l-3 6M12 9l-3 6M17 9l-3 6M21 9l-3 6M5 15v5M19 15v5',
  trap: 'M3 18h18M5 18l2-6 2 6 2-6 2 6 2-6 2 6 2-6 1 6',
  key: 'M8 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM11 12l9-9M17 6l3 3M15 8l2 2',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4M12 15v2',
  home: 'M3 11l9-8 9 8M5 9.5V21h14V9.5M10 21v-6h4v6',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  chat: 'M4 5h16v11H9l-5 4z',
  quest: 'M12 3v11M12 18.5h.01M8 3h8',
  chest: 'M3 10h18v10H3zM3 10a9 4 0 0 1 18 0M3 14h18M11 13h2v3h-2z',
  portal: 'M12 3c-3.3 0-6 4-6 9s2.7 9 6 9 6-4 6-9-2.7-9-6-9zM12 7c-1.7 0-3 2.2-3 5s1.3 5 3 5 3-2.2 3-5-1.3-5-3-5z',
  map: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14',
  heart: 'M12 20s-8-4.8-8-10.5A4.5 4.5 0 0 1 12 6.6a4.5 4.5 0 0 1 8 2.9C20 15.2 12 20 12 20zM12 9.5v6M9 12.5h6',
  save: 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7',
  sparkle: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',
  funnel: 'M3 4h18l-7 9v7l-4-2v-5z',
} as const;

export type MapIconId = keyof typeof MAP_ICONS;
export const MAP_ICON_IDS = Object.keys(MAP_ICONS) as MapIconId[];

export function mapIconPath(id: string): string | null {
  return Object.hasOwn(MAP_ICONS, id) ? MAP_ICONS[id as MapIconId] : null;
}
