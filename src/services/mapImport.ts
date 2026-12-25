import { BackendAPI } from '../api';
import { useAppStore } from '../stores/appStore';
import { pickImportFile, type FileFilter } from './importFiles';
import { notifyError } from './notify';
import { t } from '../utils/i18n/translate';
import { fileNameOf } from '../utils/pathString';

export function getMapFileFilters(): FileFilter[] {
  return [
    { name: t('fileFilter.rosMap'), extensions: ['yaml', 'yml'] },
    { name: t('fileFilter.imageMap'), extensions: ['png', 'jpg', 'jpeg', 'pgm'] },
  ];
}

/**
 * ファイルを選んでマップとして読み込み、新しいマップレイヤーとして追加する。
 * レイヤーパネル、ワークフロー、インポートの入口が共通で使う。
 *
 * @returns マップを追加したかどうか（キャンセルや失敗なら false。失敗はユーザーに知らせる）。
 */
export async function importMapFromDialog(
  options: { fitToMaps?: boolean; atSelection?: boolean } = {},
): Promise<boolean> {
  try {
    const path = await pickImportFile(getMapFileFilters());
    if (!path) return false;

    const store = useAppStore.getState();
    const fileName = fileNameOf(path) || 'Map';
    await store.runWithLoading({ message: t('map.loading'), detail: fileName, blocking: true }, async () => {
      const mapData = await BackendAPI.loadROSMap(path);
      store.addMapLayer(fileName, mapData.info, mapData.image_data_b64, mapData.width, mapData.height, {
        atSelection: options.atSelection,
      });
      if (options.fitToMaps) store.triggerFitToMaps();
    });
    return true;
  } catch (err) {
    console.error('Failed to load map:', err);
    void notifyError(t('common.errorDetail', { message: t('map.loadFailed'), error: String(err) }));
    return false;
  }
}
