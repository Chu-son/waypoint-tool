import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge that knows the design tokens in App.css. Without this it would read `text-body` as a text color
 * and drop it next to `text-text-base`, or keep both `h-8` and `h-control`.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['caption', 'label', 'body', 'title', 'page'],
      radius: ['control', 'button', 'group', 'modal', 'row', 'chip'],
      spacing: ['control', 'control-sm', 'control-xs', 'row', 'icon-sm', 'icon-md', 'icon-lg'],
      shadow: ['group', 'modal'],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
