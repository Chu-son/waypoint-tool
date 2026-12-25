import { Input } from './Input';
import { Button } from './Button';
import { cn } from '../../../utils/cn';
import { useT } from '../../../hooks/useT';

interface BrowseInputProps {
  value: string;
  onChange?: (value: string) => void;
  onBrowseClick?: () => void;
  placeholder?: string;
  list?: string;
  /** Where the dialog opens; defaults to the current value, so browsing starts from the path already entered. */
  defaultPath?: string;
  dialogOptions?: {
    directory?: boolean;
    filters?: Array<{ name: string; extensions: string[] }>;
  };
  size?: 'sm' | 'md';
  className?: string;
  inputClassName?: string;
  buttonClassName?: string;
  /** The text field's accessible name (when no `<label>` points at it). */
  ariaLabel?: string;
}

export function BrowseInput({
  value,
  onChange,
  onBrowseClick,
  placeholder,
  list,
  defaultPath,
  dialogOptions = { directory: false },
  size = 'md',
  className,
  inputClassName,
  buttonClassName,
  ariaLabel,
}: BrowseInputProps) {
  const t = useT();
  const handleBrowse = async () => {
    if (onBrowseClick) {
      onBrowseClick();
      return;
    }
    try {
      const { DialogAPI } = await import('../../../api');
      const selectedPath = await DialogAPI.open({
        multiple: false,
        directory: dialogOptions.directory,
        filters: dialogOptions.filters,
        defaultPath: (defaultPath ?? value) || undefined,
      });

      if (selectedPath) {
        const pathStr = typeof selectedPath === 'string' ? selectedPath : (selectedPath as any).path;
        if (pathStr && onChange) {
          onChange(pathStr);
        }
      }
    } catch (err) {
      console.error('Browse failed:', err);
    }
  };

  const isSm = size === 'sm';

  return (
    <div className={cn('flex gap-2 w-full', className)}>
      <Input
        type="text"
        list={list}
        value={value}
        onChange={(e) => onChange?.(e.target.value)}
        className={cn(isSm ? 'h-control-sm text-label' : 'h-control text-body', inputClassName)}
        placeholder={placeholder}
        aria-label={ariaLabel}
      />
      <Button
        variant="secondary"
        onClick={handleBrowse}
        className={cn(isSm ? 'h-control-sm px-2.5 text-label' : 'h-control px-4 shrink-0 text-body', buttonClassName)}
      >
        {t('common.browse')}
      </Button>
    </div>
  );
}
