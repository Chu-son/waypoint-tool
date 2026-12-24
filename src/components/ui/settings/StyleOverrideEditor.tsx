import { ConditionalStyleRule, WaypointShape } from '../../../types/store';
import { useT } from '../../../hooks/useT';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { Label } from '../common/Label';

interface StyleOverrideEditorProps {
  rule: ConditionalStyleRule;
  onChange: (rule: ConditionalStyleRule) => void;
  optionsList: string[];
}

const SHAPES: readonly WaypointShape[] = ['default', 'circle', 'square', 'diamond', 'star'];

export function StyleOverrideEditor({ rule, onChange, optionsList }: StyleOverrideEditorProps) {
  const t = useT();
  const targetElement = rule.targetElement;

  if (targetElement === 'waypoint') {
    const wpStyle = rule.style?.waypoint || {};

    const updateWp = (updates: Partial<typeof wpStyle>) => {
      onChange({
        ...rule,
        style: {
          ...rule.style,
          waypoint: { ...wpStyle, ...updates },
        },
      });
    };

    return (
      <div className="space-y-3 bg-surface-group p-3 rounded-group border border-border-group">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.shape')}</Label>
            <Select
              value={wpStyle.shape || 'default'}
              onChange={(e) => updateWp({ shape: e.target.value as WaypointShape })}
              className="h-8 text-label w-full"
            >
              {SHAPES.map((s) => (
                <option key={s} value={s}>
                  {t(`styleOverride.shape.${s}`)}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.label')}</Label>
            <Select
              value={wpStyle.labelVisible === undefined ? 'default' : wpStyle.labelVisible ? 'show' : 'hide'}
              onChange={(e) => {
                const val = e.target.value;
                updateWp({ labelVisible: val === 'default' ? undefined : val === 'show' });
              }}
              className="h-8 text-label w-full"
            >
              <option value="default">{t('styleOverride.followSettings')}</option>
              <option value="show">{t('styleOverride.forceShow')}</option>
              <option value="hide">{t('styleOverride.forceHide')}</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.borderColor')}</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={wpStyle.color || '#3b82f6'}
                onChange={(e) => updateWp({ color: e.target.value })}
                className="w-8 h-8 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                type="text"
                value={wpStyle.color || ''}
                onChange={(e) => updateWp({ color: e.target.value })}
                placeholder={t('styleOverride.hexExample', { example: '#ff0000' })}
                className="h-8 text-label font-mono flex-1 min-w-0"
              />
            </div>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.fillColor')}</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={wpStyle.fillColor || '#60a5fa'}
                onChange={(e) => updateWp({ fillColor: e.target.value })}
                className="w-8 h-8 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                type="text"
                value={wpStyle.fillColor || ''}
                onChange={(e) => updateWp({ fillColor: e.target.value })}
                placeholder={t('styleOverride.fillHexPlaceholder')}
                className="h-8 text-label font-mono flex-1 min-w-0"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.scaleRange', { min: '0.1', max: '5.0' })}</Label>
            <Input
              type="number"
              step="0.1"
              min="0.1"
              max="5.0"
              value={wpStyle.scale !== undefined ? String(wpStyle.scale) : ''}
              onChange={(e) => updateWp({ scale: e.target.value ? parseFloat(e.target.value) : undefined })}
              placeholder="1.0"
              className="h-8 text-label font-mono w-full"
            />
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.opacityRange')}</Label>
            <Input
              type="number"
              step="0.05"
              min="0.0"
              max="1.0"
              value={wpStyle.opacity !== undefined ? String(wpStyle.opacity) : ''}
              onChange={(e) => updateWp({ opacity: e.target.value ? parseFloat(e.target.value) : undefined })}
              placeholder="1.0"
              className="h-8 text-label font-mono w-full"
            />
          </div>
        </div>
      </div>
    );
  }

  if (targetElement === 'path') {
    const pStyle = rule.style?.path || {};

    const updatePath = (updates: Partial<typeof pStyle>) => {
      onChange({
        ...rule,
        style: {
          ...rule.style,
          path: { ...pStyle, ...updates },
        },
      });
    };

    return (
      <div className="space-y-3 bg-surface-group p-3 rounded-group border border-border-group">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.direction')}</Label>
            <Select
              value={pStyle.direction || 'outgoing'}
              onChange={(e) => updatePath({ direction: e.target.value as any })}
              className="h-8 text-label w-full"
            >
              <option value="outgoing">{t('styleOverride.direction.outgoing')}</option>
              <option value="incoming">{t('styleOverride.direction.incoming')}</option>
            </Select>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.dash')}</Label>
            <Select
              value={pStyle.dashPattern || 'solid'}
              onChange={(e) => updatePath({ dashPattern: e.target.value as any })}
              className="h-8 text-label w-full"
            >
              <option value="solid">{t('styleOverride.dash.solid')}</option>
              <option value="dashed">{t('styleOverride.dash.dashed')}</option>
              <option value="dotted">{t('styleOverride.dash.dotted')}</option>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.pathColor')}</Label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={pStyle.color || '#3b82f6'}
                onChange={(e) => updatePath({ color: e.target.value })}
                className="w-8 h-8 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                type="text"
                value={pStyle.color || ''}
                onChange={(e) => updatePath({ color: e.target.value })}
                placeholder={t('styleOverride.hexExample', { example: '#10b981' })}
                className="h-8 text-label font-mono flex-1 min-w-0"
              />
            </div>
          </div>

          <div>
            <Label className="text-label mb-1">{t('common.opacity')}</Label>
            <Input
              type="number"
              step="0.05"
              min="0.0"
              max="1.0"
              value={pStyle.opacity !== undefined ? String(pStyle.opacity) : ''}
              onChange={(e) => updatePath({ opacity: e.target.value ? parseFloat(e.target.value) : undefined })}
              placeholder="0.7"
              className="h-8 text-label font-mono w-full"
            />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-border-base">
          <Label className="text-label">{t('styleOverride.widthMode')}</Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-caption text-text-muted mb-1">{t('styleOverride.fixedWidth')}</Label>
              <Input
                type="number"
                step="0.05"
                min="0.01"
                max="5.0"
                value={pStyle.width !== undefined ? String(pStyle.width) : ''}
                disabled={Boolean(pStyle.widthFromOption)}
                onChange={(e) => updatePath({ width: e.target.value ? parseFloat(e.target.value) : undefined })}
                placeholder="0.2"
                className="h-8 text-label font-mono w-full"
              />
            </div>

            <div>
              <Label className="text-caption text-text-muted mb-1">{t('styleOverride.fromOption')}</Label>
              <Select
                value={pStyle.widthFromOption || ''}
                onChange={(e) => updatePath({ widthFromOption: e.target.value || undefined })}
                className="h-8 text-label font-mono w-full"
              >
                <option value="">{t('styleOverride.noOption')}</option>
                {optionsList.map((opt) => (
                  <option key={opt} value={opt}>
                    {`options.${opt}`}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (targetElement === 'footprint') {
    const fpStyle = rule.style?.footprint || {};

    const updateFp = (updates: Partial<typeof fpStyle>) => {
      onChange({
        ...rule,
        style: {
          ...rule.style,
          footprint: { ...fpStyle, ...updates },
        },
      });
    };

    return (
      <div className="space-y-3 bg-surface-group p-3 rounded-group border border-border-group">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.visibility')}</Label>
            <Select
              value={fpStyle.visibleMode || 'default'}
              onChange={(e) => updateFp({ visibleMode: e.target.value as any })}
              className="h-8 text-label w-full"
            >
              <option value="default">{t('styleOverride.followSettings')}</option>
              <option value="force_show">{t('styleOverride.forceShow')}</option>
              <option value="force_hide">{t('styleOverride.forceHide')}</option>
            </Select>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.sizeMode')}</Label>
            <Select
              value={fpStyle.sizeMode || 'default'}
              onChange={(e) => updateFp({ sizeMode: e.target.value as any })}
              className="h-8 text-label w-full"
            >
              <option value="default">{t('styleOverride.size.default')}</option>
              <option value="scale">{t('styleOverride.size.scale')}</option>
              <option value="from_option">{t('styleOverride.fromOption')}</option>
              <option value="custom_value">{t('styleOverride.size.custom_value')}</option>
            </Select>
          </div>
        </div>

        {fpStyle.sizeMode === 'scale' && (
          <div>
            <Label className="text-label mb-1">{t('styleOverride.scaleRange', { min: '0.1', max: '10.0' })}</Label>
            <Input
              type="number"
              step="0.1"
              min="0.1"
              max="10.0"
              value={fpStyle.scale !== undefined ? String(fpStyle.scale) : ''}
              onChange={(e) => updateFp({ scale: e.target.value ? parseFloat(e.target.value) : undefined })}
              placeholder="1.5"
              className="h-8 text-label font-mono w-full"
            />
          </div>
        )}

        {fpStyle.sizeMode === 'from_option' && (
          <div>
            <Label className="text-label mb-1">{t('styleOverride.optionKey')}</Label>
            <Select
              value={fpStyle.sizeOptionKey || ''}
              onChange={(e) => updateFp({ sizeOptionKey: e.target.value || undefined })}
              className="h-8 text-label font-mono w-full"
            >
              <option value="">{t('styleOverride.selectKey')}</option>
              {optionsList.map((opt) => (
                <option key={opt} value={opt}>
                  {`options.${opt}`}
                </option>
              ))}
            </Select>
          </div>
        )}

        {fpStyle.sizeMode === 'custom_value' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <Label className="text-label mb-1">{t('styleOverride.radius')}</Label>
              <Input
                type="number"
                step="0.05"
                min="0.01"
                value={fpStyle.customRadius !== undefined ? String(fpStyle.customRadius) : ''}
                onChange={(e) => updateFp({ customRadius: e.target.value ? parseFloat(e.target.value) : undefined })}
                placeholder="0.3"
                className="h-8 text-label font-mono w-full"
              />
            </div>
            <div>
              <Label className="text-label mb-1">{t('styleOverride.length')}</Label>
              <Input
                type="number"
                step="0.05"
                min="0.01"
                value={fpStyle.customLength !== undefined ? String(fpStyle.customLength) : ''}
                onChange={(e) => updateFp({ customLength: e.target.value ? parseFloat(e.target.value) : undefined })}
                placeholder="0.6"
                className="h-8 text-label font-mono w-full"
              />
            </div>
            <div>
              <Label className="text-label mb-1">{t('styleOverride.width')}</Label>
              <Input
                type="number"
                step="0.05"
                min="0.01"
                value={fpStyle.customWidth !== undefined ? String(fpStyle.customWidth) : ''}
                onChange={(e) => updateFp({ customWidth: e.target.value ? parseFloat(e.target.value) : undefined })}
                placeholder="0.4"
                className="h-8 text-label font-mono w-full"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.borderColor')}</Label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={fpStyle.strokeColor || '#f59e0b'}
                onChange={(e) => updateFp({ strokeColor: e.target.value })}
                className="w-7 h-7 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                type="text"
                value={fpStyle.strokeColor || ''}
                onChange={(e) => updateFp({ strokeColor: e.target.value })}
                placeholder={'Hex'}
                className="h-8 text-label font-mono flex-1 min-w-0"
              />
            </div>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.fillColor')}</Label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={fpStyle.fillColor || '#fbbf24'}
                onChange={(e) => updateFp({ fillColor: e.target.value })}
                className="w-7 h-7 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                type="text"
                value={fpStyle.fillColor || ''}
                onChange={(e) => updateFp({ fillColor: e.target.value })}
                placeholder={'Hex'}
                className="h-8 text-label font-mono flex-1 min-w-0"
              />
            </div>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.fillOpacity')}</Label>
            <Input
              type="number"
              step="0.05"
              min="0.0"
              max="1.0"
              value={fpStyle.fillAlpha !== undefined ? String(fpStyle.fillAlpha) : ''}
              onChange={(e) => updateFp({ fillAlpha: e.target.value ? parseFloat(e.target.value) : undefined })}
              placeholder="0.2"
              className="h-8 text-label font-mono w-full"
            />
          </div>
        </div>
      </div>
    );
  }

  if (targetElement === 'annotation') {
    const annStyle = rule.style?.annotation || {};

    const updateAnn = (updates: Partial<typeof annStyle>) => {
      onChange({
        ...rule,
        style: {
          ...rule.style,
          annotation: { ...annStyle, ...updates },
        },
      });
    };

    return (
      <div className="space-y-3 bg-surface-group p-3 rounded-group border border-border-group">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.visibility')}</Label>
            <Select
              value={annStyle.visible === undefined ? 'default' : annStyle.visible ? 'show' : 'hide'}
              onChange={(e) => {
                const val = e.target.value;
                updateAnn({ visible: val === 'default' ? undefined : val === 'show' });
              }}
              className="h-8 text-label w-full"
            >
              <option value="default">{t('styleOverride.followSettings')}</option>
              <option value="show">{t('styleOverride.forceShow')}</option>
              <option value="hide">{t('styleOverride.forceHide')}</option>
            </Select>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.strokeWidth')}</Label>
            <Input
              type="number"
              step="0.5"
              min="0.5"
              max="20"
              value={annStyle.strokeWidth !== undefined ? String(annStyle.strokeWidth) : ''}
              onChange={(e) => updateAnn({ strokeWidth: e.target.value ? parseFloat(e.target.value) : undefined })}
              placeholder="2.0"
              className="h-8 text-label font-mono w-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label className="text-label mb-1">{t('styleOverride.borderColor')}</Label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={annStyle.strokeColor || '#ec4899'}
                onChange={(e) => updateAnn({ strokeColor: e.target.value })}
                className="w-7 h-7 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                type="text"
                value={annStyle.strokeColor || ''}
                onChange={(e) => updateAnn({ strokeColor: e.target.value })}
                placeholder={'Hex'}
                className="h-8 text-label font-mono flex-1 min-w-0"
              />
            </div>
          </div>

          <div>
            <Label className="text-label mb-1">{t('styleOverride.fillColor')}</Label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                value={annStyle.fillColor || '#f472b6'}
                onChange={(e) => updateAnn({ fillColor: e.target.value })}
                className="w-7 h-7 rounded-control border border-border-base cursor-pointer bg-transparent p-0 shrink-0"
              />
              <Input
                type="text"
                value={annStyle.fillColor || ''}
                onChange={(e) => updateAnn({ fillColor: e.target.value })}
                placeholder={'Hex'}
                className="h-8 text-label font-mono flex-1 min-w-0"
              />
            </div>
          </div>

          <div>
            <Label className="text-label mb-1">{t('common.opacity')}</Label>
            <Input
              type="number"
              step="0.05"
              min="0.0"
              max="1.0"
              value={annStyle.opacity !== undefined ? String(annStyle.opacity) : ''}
              onChange={(e) => updateAnn({ opacity: e.target.value ? parseFloat(e.target.value) : undefined })}
              placeholder="1.0"
              className="h-8 text-label font-mono w-full"
            />
          </div>
        </div>
      </div>
    );
  }

  return null;
}
