import { describe, it, expect } from 'vitest';
import { cn } from './cn';

describe('cn with the design tokens', () => {
  it('keeps a token font size next to a text color', () => {
    expect(cn('text-body text-text-base').split(' ')).toEqual(['text-body', 'text-text-base']);
  });

  it('lets a later size, radius or height replace an earlier one', () => {
    expect(cn('text-body', 'text-caption')).toBe('text-caption');
    expect(cn('rounded-control', 'rounded-group')).toBe('rounded-group');
    expect(cn('h-control', 'h-control-sm')).toBe('h-control-sm');
    expect(cn('size-icon-sm', 'size-icon-md')).toBe('size-icon-md');
    expect(cn('shadow-group', 'shadow-modal')).toBe('shadow-modal');
  });

  it('lets a caller override a token with a plain Tailwind value', () => {
    expect(cn('h-control', 'h-6')).toBe('h-6');
    expect(cn('text-body', 'text-xs')).toBe('text-xs');
  });
});
