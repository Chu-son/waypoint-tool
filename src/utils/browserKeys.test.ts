import { describe, it, expect } from 'vitest';
import { isBrowserCommandKey, type KeyLike } from './browserKeys';

const key = (k: string, mods: Partial<KeyLike> = {}): KeyLike => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe('isBrowserCommandKey', () => {
  it.each([
    ['F5', key('F5')],
    ['Ctrl+R', key('r', { ctrlKey: true })],
    ['Ctrl+Shift+R', key('R', { ctrlKey: true, shiftKey: true })],
    ['Ctrl+P', key('p', { ctrlKey: true })],
    ['Ctrl+F', key('f', { ctrlKey: true })],
    ['F3', key('F3')],
    ['F7', key('F7')],
    ['Alt+Left', key('ArrowLeft', { altKey: true })],
    ['Alt+Right', key('ArrowRight', { altKey: true })],
  ])('takes %s from the WebView', (_, e) => {
    expect(isBrowserCommandKey(e)).toBe(true);
  });

  it.each([
    ['Ctrl+Z', key('z', { ctrlKey: true })],
    ['Ctrl+C', key('c', { ctrlKey: true })],
    ['Ctrl+V', key('v', { ctrlKey: true })],
    ['Ctrl+=', key('=', { ctrlKey: true })],
    ['Alt+Up', key('ArrowUp', { altKey: true })],
    ['Ctrl+Alt+F', key('f', { ctrlKey: true, altKey: true })],
    ['R', key('r')],
    ['Left', key('ArrowLeft')],
  ])('leaves %s alone', (_, e) => {
    expect(isBrowserCommandKey(e)).toBe(false);
  });
});
