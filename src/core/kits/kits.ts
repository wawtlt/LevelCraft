import type { FieldKind, FieldValue, ObjectShape } from '@/core/model/schema';

/**
 * Built-in genre kits: object type templates in code. Nothing here is stored in a project
 * until a type is used (then it is copied into `project.objectTypes`, see kitTypes.ts).
 *
 * Kits carry keys only; display names come from the locale files:
 *   genres.<genre>, gameModes.<mode>, kits.<kit>, kitCategories.<category>,
 *   kitTypes.<kit>.<type>, kitFields.<field>, kitOptions.<option>
 * Adding a kit = adding a `Kit` entry plus its locale strings (a unit test checks them).
 */

export const GENRES = [
  'fps',
  'tps',
  'racing',
  'horror',
  'rpg',
  'action',
  'platformer',
  'adventure',
  'survival',
  'towerDefense',
  'strategy',
  'puzzle',
  'simulation',
  'sandbox',
] as const;
export type Genre = (typeof GENRES)[number];

export const isBuiltInGenre = (value: string): value is Genre => (GENRES as readonly string[]).includes(value);

/** Suggested game modes per genre (stored as "<genre>.<mode>" ids). */
export const GENRE_MODES = {
  fps: ['teamDeathmatch', 'bombDefusal', 'captureTheFlag', 'domination', 'battleRoyale', 'arena', 'pve'],
  tps: ['teamDeathmatch', 'bombDefusal', 'battleRoyale', 'pve'],
  racing: ['circuit', 'street', 'offroad', 'drift', 'kart', 'checkpointRace'],
  horror: ['asymmetric', 'escape', 'survivalHorror'],
  rpg: ['field', 'dungeon', 'town', 'bossArea'],
  action: ['stage', 'bossArea', 'combatArea'],
  platformer: ['stage'],
  adventure: ['exploration'],
  survival: ['openWorld'],
  towerDefense: ['lanes'],
  strategy: ['skirmish'],
  puzzle: ['stage'],
  simulation: ['sandbox'],
  sandbox: ['sandbox'],
} as const satisfies Record<Genre, readonly string[]>;

export const modeId = (genre: Genre, mode: string) => `${genre}.${mode}`;

export const KIT_CATEGORIES = [
  'structure',
  'spawns',
  'objectives',
  'tactical',
  'zones',
  'items',
  'track',
  'events',
  'navigation',
  'custom',
] as const;
export type KitCategory = (typeof KIT_CATEGORIES)[number];

export interface KitField {
  /** Property key, also the locale key under `kitFields`. */
  key: string;
  kind: FieldKind;
  /** Option keys for select fields (locale `kitOptions.<option>`; the stored value is the key). */
  options?: readonly string[];
  default: FieldValue;
  sequence?: boolean;
}

export interface KitType {
  key: string;
  category: KitCategory;
  shape: ObjectShape;
  /** Map icon id (mapIcons.ts). */
  icon: string;
  color: string;
  width: number;
  height: number;
  fields?: readonly KitField[];
  /** Blocks the sight-line check (walls, cover). */
  blocksSight?: boolean;
}

export interface Kit {
  id: string;
  /** Genres the kit is meant for; empty = every map (shown for any genre). */
  genres: readonly Genre[];
  types: readonly KitType[];
}

const order: KitField = { key: 'order', kind: 'number', default: 1, sequence: true };
const team: KitField = { key: 'team', kind: 'select', options: ['teamA', 'teamB', 'neutral'], default: 'teamA' };
const label: KitField = { key: 'label', kind: 'text', default: '' };
const note = (key: string): KitField => ({ key, kind: 'text', default: '' });

const marker = (key: string, category: KitCategory, icon: string, color: string, fields?: readonly KitField[]): KitType => ({
  key,
  category,
  shape: 'marker',
  icon,
  color,
  width: 1,
  height: 1,
  fields,
});
const zone = (key: string, category: KitCategory, icon: string, color: string, size: [number, number], fields?: readonly KitField[]): KitType => ({
  key,
  category,
  shape: 'zone',
  icon,
  color,
  width: size[0],
  height: size[1],
  fields,
});
const box = (key: string, category: KitCategory, icon: string, color: string, size: [number, number], fields?: readonly KitField[]): KitType => ({
  key,
  category,
  shape: 'box',
  icon,
  color,
  width: size[0],
  height: size[1],
  fields,
});

export const KITS: readonly Kit[] = [
  {
    id: 'common',
    genres: [],
    types: [
      { ...box('wall', 'structure', '', '#64748b', [4, 0.5]), blocksSight: true },
      box('door', 'structure', 'door', '#b45309', [1, 0.3]),
      box('window', 'structure', 'window', '#38bdf8', [1, 0.2]),
      box('stairs', 'structure', 'stairs', '#94a3b8', [2, 3]),
      zone('area', 'zones', '', '#22c55e', [6, 4], [label]),
      marker('spawnPoint', 'spawns', 'user', '#22c55e'),
      marker('itemSpawn', 'items', 'box', '#eab308', [note('item')]),
      marker('customPoint', 'custom', 'sparkle', '#a78bfa', [label]),
    ],
  },
  {
    id: 'shooter',
    genres: ['fps', 'tps'],
    types: [
      marker('playerSpawn', 'spawns', 'user', '#22c55e'),
      marker('attackerSpawn', 'spawns', 'users', '#ef4444', [{ ...team, default: 'teamA' }]),
      marker('defenderSpawn', 'spawns', 'shield', '#3b82f6', [{ ...team, default: 'teamB' }]),
      marker('enemySpawn', 'spawns', 'skull', '#dc2626'),
      marker('objective', 'objectives', 'star', '#facc15', [label]),
      zone('bombSite', 'objectives', 'bomb', '#f97316', [6, 6], [{ key: 'site', kind: 'select', options: ['siteA', 'siteB', 'siteC'], default: 'siteA' }]),
      zone('capturePoint', 'objectives', 'flag', '#eab308', [4, 4], [label]),
      {
        ...box('cover', 'tactical', 'shield', '#78716c', [2, 1], [{ key: 'height', kind: 'select', options: ['low', 'high'], default: 'low' }]),
        blocksSight: true,
      },
      zone('chokePoint', 'tactical', 'funnel', '#fb923c', [3, 3]),
      marker('sniperPosition', 'tactical', 'crosshair', '#c084fc'),
      zone('highGround', 'tactical', 'arrowUp', '#a3e635', [4, 4]),
      zone('lowGround', 'tactical', 'arrowDown', '#0ea5e9', [4, 4]),
      zone('dangerZone', 'zones', 'warning', '#ef4444', [6, 6]),
      zone('safeZone', 'zones', 'check', '#22c55e', [6, 6]),
      marker('weaponSpawn', 'items', 'crosshair', '#f59e0b', [note('weapon')]),
      marker('extractionPoint', 'objectives', 'exit', '#10b981'),
    ],
  },
  {
    id: 'racing',
    genres: ['racing'],
    types: [
      box('startLine', 'track', 'play', '#22c55e', [8, 0.5]),
      box('finishLine', 'track', 'finish', '#f8fafc', [8, 0.5]),
      box('checkpoint', 'track', 'flag', '#facc15', [8, 0.4], [order]),
      marker('trackPoint', 'track', 'dot', '#94a3b8', [order, { key: 'width', kind: 'number', default: 8 }, { key: 'elevation', kind: 'number', default: 0 }]),
      marker('waypoint', 'navigation', 'pin', '#38bdf8', [order]),
      zone('pitArea', 'zones', 'wrench', '#60a5fa', [10, 4]),
      marker('respawnPoint', 'spawns', 'refresh', '#22c55e', [order]),
      box('boostPad', 'track', 'bolt', '#06b6d4', [2, 2]),
      zone('hazard', 'zones', 'warning', '#ef4444', [4, 4], [note('hazard')]),
      zone('shortcut', 'track', 'shortcut', '#a855f7', [4, 10]),
      box('road', 'track', '', '#475569', [8, 20]),
      box('trackBoundary', 'structure', '', '#f1f5f9', [20, 0.3]),
      box('barrier', 'structure', 'barrier', '#e11d48', [6, 0.5]),
      zone('spectatorArea', 'zones', 'users', '#a1a1aa', [10, 4]),
    ],
  },
  {
    id: 'horror',
    genres: ['horror'],
    types: [
      marker('killerSpawn', 'spawns', 'skull', '#b91c1c'),
      marker('survivorSpawn', 'spawns', 'users', '#22c55e'),
      marker('patrolPoint', 'navigation', 'pin', '#f43f5e', [order, { key: 'wait', kind: 'number', default: 0 }]),
      zone('eventTrigger', 'events', 'bolt', '#f59e0b', [3, 3], [note('event')]),
      marker('trap', 'events', 'trap', '#dc2626', [note('effect')]),
      marker('hidingSpot', 'tactical', 'eyeOff', '#6366f1'),
      marker('escapePoint', 'objectives', 'exit', '#10b981'),
      marker('keyItem', 'items', 'key', '#facc15', [note('opens')]),
      { ...box('lockedDoor', 'structure', 'lock', '#b45309', [1, 0.3], [note('key')]), blocksSight: true },
      zone('safeRoom', 'zones', 'home', '#22c55e', [6, 5]),
      marker('horrorObjective', 'objectives', 'star', '#facc15', [label]),
      marker('soundEvent', 'events', 'speaker', '#38bdf8', [note('sound'), { key: 'radius', kind: 'number', default: 5 }]),
      zone('dangerArea', 'zones', 'warning', '#ef4444', [6, 6]),
      marker('customGimmick', 'custom', 'sparkle', '#a78bfa', [note('behavior')]),
    ],
  },
  {
    id: 'rpg',
    genres: ['rpg', 'action'],
    types: [
      marker('npcSpawn', 'spawns', 'chat', '#22c55e', [note('npc')]),
      marker('enemySpawn', 'spawns', 'skull', '#dc2626', [note('enemy'), { key: 'level', kind: 'number', default: 1 }]),
      marker('bossSpawn', 'spawns', 'crown', '#9333ea', [note('boss')]),
      marker('questMarker', 'objectives', 'quest', '#facc15', [note('quest')]),
      marker('treasure', 'items', 'chest', '#f59e0b', [note('contents')]),
      marker('dungeonEntrance', 'navigation', 'stairs', '#a16207', [note('destination')]),
      marker('exit', 'navigation', 'exit', '#10b981', [note('destination')]),
      marker('teleportPoint', 'navigation', 'portal', '#8b5cf6', [note('destination')]),
      marker('fastTravelPoint', 'navigation', 'map', '#0ea5e9'),
      marker('healingPoint', 'items', 'heart', '#f43f5e'),
      marker('savePoint', 'items', 'save', '#3b82f6'),
      marker('itemLocation', 'items', 'box', '#eab308', [note('item')]),
      zone('eventTrigger', 'events', 'bolt', '#f59e0b', [3, 3], [note('event')]),
      zone('areaBoundary', 'zones', '', '#22c55e', [12, 10], [label, { key: 'level', kind: 'number', default: 1 }]),
    ],
  },
];

export function findKit(kitId: string): Kit | undefined {
  return KITS.find((k) => k.id === kitId);
}

export function findKitType(kitId: string, key: string): KitType | undefined {
  return findKit(kitId)?.types.find((t) => t.key === key);
}

/** `source` value of a project type copied from a kit. */
export const kitSource = (kitId: string, key: string) => `${kitId}.${key}`;

/** The kit template a project type was copied from ("racing.checkpoint"). */
export function findKitTypeBySource(source: string): KitType | undefined {
  const dot = source.indexOf('.');
  return dot < 0 ? undefined : findKitType(source.slice(0, dot), source.slice(dot + 1));
}

/** Kits for the chosen genres (common kits always; every kit when no genre is chosen). */
export function kitsForGenres(genres: readonly string[]): Kit[] {
  const chosen = genres.filter(isBuiltInGenre);
  if (chosen.length === 0) return [...KITS];
  return KITS.filter((kit) => kit.genres.length === 0 || kit.genres.some((g) => chosen.includes(g)));
}
