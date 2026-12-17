import type { Messages } from './en';

export const ja: Messages = {
  app: {
    name: 'LevelCraft',
  },
  common: {
    notImplemented: '{{label}}（未実装）',
  },
  toolbar: {
    newProject: '新規プロジェクト',
    open: '開く',
    save: '保存',
    export: 'エクスポート',
    undo: '元に戻す',
    redo: 'やり直す',
    tools: 'ツール',
    toolSelect: '選択 (V)',
    toolPan: 'パン (H)',
    toolRect: '矩形 (R)',
    grid: 'グリッド表示',
    snap: 'グリッドにスナップ',
    zoom: 'ズーム',
    zoomIn: '拡大',
    zoomOut: '縮小',
    resetView: '表示をリセット (100%)',
    language: '言語',
  },
  floors: {
    title: '階層',
    add: '階層を追加',
    empty: '階層はまだありません。',
  },
  objects: {
    title: 'オブジェクト',
    empty: 'この階層にオブジェクトはありません。矩形ツール (R) を選んでキャンバス上をドラッグしてください。',
  },
  objectKinds: {
    rect: '矩形',
  },
  status: {
    grid: 'グリッド {{size}}',
    snapOn: 'スナップ ON（Alt で一時解除）',
    snapOff: 'スナップ OFF',
  },
  properties: {
    title: 'プロパティ',
    nothingSelected: '何も選択されていません',
    hint: 'キャンバス上のオブジェクトを選択すると、ここでプロパティを編集できます。',
  },
  canvas: {
    label: 'マップキャンバス',
  },
};
