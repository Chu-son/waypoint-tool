import { describe, it, expect } from 'vitest';
import {
  dirNameOf,
  fileNameOf,
  isForeignAbsolutePath,
  isSamePath,
  isWindowsAbsolutePath,
  toDisplayPath,
} from './pathString';

describe('pathString', () => {
  it.each([
    ['/home/me/a.wptroj', 'a.wptroj', '/home/me'],
    ['C:\\Users\\me\\a.wptroj', 'a.wptroj', 'C:\\Users\\me'],
    ['C:/Users/me/a.wptroj', 'a.wptroj', 'C:/Users/me'],
    ['a.wptroj', 'a.wptroj', 'a.wptroj'],
  ])('%s has the file name %s in %s', (path, file, dir) => {
    expect(fileNameOf(path)).toBe(file);
    expect(dirNameOf(path)).toBe(dir);
  });

  it.each([
    ['C:\\out', true],
    ['d:/out', true],
    ['\\\\server\\share\\out', true],
    ['/home/me', false],
    ['out', false],
  ])('%s is a Windows absolute path: %s', (path, expected) => {
    expect(isWindowsAbsolutePath(path)).toBe(expected);
  });

  it('finds absolute paths saved on the other OS', () => {
    expect(isForeignAbsolutePath('/home/me/out', true)).toBe(true);
    expect(isForeignAbsolutePath('C:\\out', true)).toBe(false);
    expect(isForeignAbsolutePath('C:\\out', false)).toBe(true);
    expect(isForeignAbsolutePath('\\\\server\\share', false)).toBe(true);
    expect(isForeignAbsolutePath('/home/me/out', false)).toBe(false);
    expect(isForeignAbsolutePath('', true)).toBe(false);
    expect(isForeignAbsolutePath(undefined, false)).toBe(false);
  });

  it('compares Windows paths without case and either separator', () => {
    expect(isSamePath('C:\\Work\\A.wptroj', 'c:/work/a.wptroj')).toBe(true);
    expect(isSamePath('/home/me/A.wptroj', '/home/me/a.wptroj')).toBe(false);
    expect(isSamePath('/home/me/a.wptroj', '/home/me/a.wptroj')).toBe(true);
  });

  it('shows a path with the separator of the folder it is in', () => {
    expect(toDisplayPath('C:/out/maps/a.png', 'C:\\out')).toBe('C:\\out\\maps\\a.png');
    expect(toDisplayPath('/out/maps/a.png', '/out')).toBe('/out/maps/a.png');
  });
});
