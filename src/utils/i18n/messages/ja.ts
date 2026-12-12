/**
 * Japanese interface text: the source of truth for the message keys. `en.ts` must have exactly the same keys.
 *
 * Keys are flat, dot-separated by area (`settings.general.language`). `{name}` is replaced by the `name` parameter.
 * Terms follow the glossary in docs/RULES.md.
 */
export const ja = {
  // Shared words
  'common.cancel': 'キャンセル',
  'common.none': 'なし',

  // Settings modal
  'settings.title': 'ユーザー設定',
  'settings.sections': '設定の項目',
  'settings.group.immediate': 'すぐ反映',
  'settings.group.onApply': '適用で反映',
  'settings.tab.general': '一般',
  'settings.tab.appearance': '外観',
  'settings.tab.conditionalStyles': '条件付きスタイル',
  'settings.tab.exportTemplates': 'エクスポートテンプレート',
  'settings.tab.plugins': 'プラグイン',
  'settings.tab.optionSchema': 'オプションスキーマ',
  'settings.tab.robotFootprint': 'ロボットの外形',
  'settings.unapplied.badge': '未適用の変更',
  'settings.unapplied.inNav': '（未適用の変更あり）',
  'settings.unapplied.discard': '変更を破棄',
  'settings.unapplied.discardTitle': '適用していない編集を破棄',
  'settings.unapplied.title': '未適用の変更',
  'settings.unapplied.message':
    '「{tab}」に適用していない変更があります。\n\n適用するか、変更を破棄するかを選んでください。',
  'settings.unapplied.applyAndSwitch': '適用して移動',
  'settings.unapplied.discardAndSwitch': '破棄して移動',
  'settings.unapplied.applyAndClose': '適用して閉じる',
  'settings.unapplied.discardAndClose': '破棄して閉じる',

  // Settings › General
  'settings.general.title': '一般設定',
  'settings.general.subtitle': 'ウェイポイントの番号の付け方、数値の精度、実行環境のパスを設定します。',
  'settings.general.language': '表示言語',
  'settings.general.languageDescription': 'メニュー・パネル・設定などの表示に使う言語。すぐに切り替わります。',
  'settings.general.languageSystem': 'システムに合わせる（{language}）',
  'settings.general.conventions': 'システムと座標の表示',
  'settings.general.conventionsDescription': 'アプリ全体の動作と、座標の表示のしかた。',
  'settings.general.indexStart': 'ウェイポイント番号の開始値',
  'settings.general.indexStartDescription':
    'キャンバスとエクスポートで、ウェイポイントの番号を 0 と 1 のどちらから数えるか。',
  'settings.general.indexStart0': '0（0 始まり: 0, 1, 2...）',
  'settings.general.indexStart1': '1（1 始まり: 1, 2, 3...）',
  'settings.general.decimalPrecision': '小数点以下の桁数',
  'settings.general.decimalPrecisionDescription': '座標と数値の欄に表示する小数点以下の桁数。',
  'settings.general.integersAsFloat': '整数を小数として書き出す',
  'settings.general.integersAsFloatDescription':
    'エクスポートするファイルで、整数を小数として書きます（例: 0 を 0.0）。ウェイポイント番号と整数型のオプションは整数のままです。',
  'settings.general.lastDirectory': '最後に使ったフォルダー',
  'settings.general.lastDirectoryDescription':
    '開く・保存のダイアログで最初に表示する場所。アプリを閉じても覚えています。',
  'settings.general.performance': 'パフォーマンス',
  'settings.general.performanceDescription': 'マップを合成し直すときに、メモリを使って速くします。',
  'settings.general.blendCache': '合成プレビューのデータをキャッシュする',
  'settings.general.blendCacheDescription':
    '読み込んだマップレイヤーとラスタライズしたカスタムレイヤーをメモリに残し、編集後のエクスポートプレビューと占有の強調表示を速く更新します。プレビューの表示中はメモリを多く使うので、メモリの少ないマシンではオフにしてください。',
  'settings.general.python': 'Python 環境',
  'settings.general.pythonDescription': 'ジェネレーターのプラグインを実行するコマンド、または仮想環境のパス。',
  'settings.general.pythonPath': 'Python インタープリターのパス（全体）',
  'settings.general.pythonPathDescription':
    'Python のプラグインを実行するときに使う、既定のコマンドまたは絶対パス（例: `python`、`python3`、`/path/to/venv/bin/python`）。',
  'settings.general.pythonPathPlaceholder': '例: python, python3, /usr/bin/python3.10',
} as const;

export type MessageKey = keyof typeof ja;
