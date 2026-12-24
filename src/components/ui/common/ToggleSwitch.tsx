import { cn } from '../../../utils/cn';

export interface ToggleSwitchProps {
  checked: boolean;
  /** Neither on nor off, as for items that differ: the knob sits in the middle, and a press turns it on. */
  mixed?: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  title?: string;
  'aria-label'?: string;
}

export function ToggleSwitch({
  checked,
  mixed = false,
  onChange,
  disabled = false,
  className,
  title,
  'aria-label': ariaLabel,
}: ToggleSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={mixed ? 'mixed' : checked}
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      onClick={() => onChange(mixed ? true : !checked)}
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-base/50 disabled:opacity-50 disabled:cursor-not-allowed',
        checked && !mixed ? 'bg-primary-base' : 'bg-border-strong',
        className,
      )}
    >
      <span
        className={cn(
          'pointer-events-none inline-block h-5 w-5 transform rounded-full shadow ring-0 transition duration-200 ease-in-out',
          mixed
            ? 'translate-x-2.5 bg-text-muted'
            : checked
              ? 'translate-x-5 bg-text-inverse'
              : 'translate-x-0 bg-text-muted',
        )}
      />
    </button>
  );
}
