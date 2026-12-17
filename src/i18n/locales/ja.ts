import type { Messages } from './en';

export const ja: Messages = {
  app: {
    name: 'LevelCraft',
  },
  common: {
    notImplemented: '{{label}}（未実装）',
    cancel: 'キャンセル',
    delete: '削除',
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
    addAbove: '上の階',
    addBasement: '地下',
    addRoof: '屋上',
    rename: '階層名を変更',
    renameHint: 'ダブルクリックで名前を変更',
    nameLabel: '階層名',
    duplicate: '階層を複製（オブジェクトごと）',
    delete: '階層を削除',
    copyName: '{{name}} のコピー',
    objectCount: 'オブジェクト {{n}} 個',
    deleteTitle: '階層を削除',
    deleteMessage: '「{{name}}」を削除しますか？この階層のオブジェクト {{n}} 個も削除されます。この操作は元に戻せません。',
    category: {
      roof: '屋上',
      upper: '上階',
      ground: '地上',
      basement: '地下',
    },
  },
  objects: {
    title: 'オブジェクト',
    empty: 'この階層にオブジェクトはありません。矩形ツール (R) を選んでキャンバス上をドラッグしてください。',
  },
  objectKinds: {
    rect: '矩形',
  },
  status: {
    floor: '階層: {{name}}',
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
