import { useT } from '../../../hooks/useT';
import { LabeledNumericInput } from '../common/LabeledNumericInput';

interface RectangleFormProps {
  data: any;
  onChange: (val: any) => void;
  precision?: number;
  showFooterHint?: boolean;
  inputSize?: 'sm' | 'md';
}

export function RectangleForm({
  data,
  onChange,
  precision = 2,
  showFooterHint = false,
  inputSize = 'sm',
}: RectangleFormProps) {
  const t = useT();
  const inputClassName = inputSize === 'md' ? 'h-8 text-label' : 'h-7 text-caption';

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <LabeledNumericInput
          label={t('plugin.rect.width')}
          value={data.width ?? 0}
          precision={precision}
          onChange={(val) => onChange({ ...data, width: Math.max(0, val) })}
          inputClassName={inputClassName}
        />
        <LabeledNumericInput
          label={t('plugin.rect.height')}
          value={data.height ?? 0}
          precision={precision}
          onChange={(val) => onChange({ ...data, height: Math.max(0, val) })}
          inputClassName={inputClassName}
        />
        <LabeledNumericInput
          label={t('plugin.rect.centerX')}
          value={data.center?.x ?? 0}
          precision={precision}
          onChange={(val) => onChange({ ...data, center: { ...data.center, x: val } })}
          inputClassName={inputClassName}
        />
        <LabeledNumericInput
          label={t('plugin.rect.centerY')}
          value={data.center?.y ?? 0}
          precision={precision}
          onChange={(val) => onChange({ ...data, center: { ...data.center, y: val } })}
          inputClassName={inputClassName}
        />
        <div className="col-span-2">
          <LabeledNumericInput
            label={t('plugin.rect.yaw')}
            value={((data.yaw ?? 0) * 180) / Math.PI}
            precision={1}
            onChange={(val) => onChange({ ...data, yaw: (val * Math.PI) / 180 })}
            inputClassName={inputClassName}
          />
        </div>
      </div>
      {showFooterHint && (
        <div className="text-center text-text-muted text-caption mt-1 font-sans border-t border-border-base pt-1">
          {t('plugin.rect.footerHint')}
        </div>
      )}
    </div>
  );
}
