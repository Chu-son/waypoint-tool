import { describe, it, expect } from 'vitest';
import { uniqueSetName } from './uniqueSetName';

describe('uniqueSetName', () => {
  it.each([
    ['is free', 'Navigation', ['Localization'], 'Navigation'],
    ['is taken', 'Navigation', ['Navigation'], 'Navigation (2)'],
    ['is taken along with its numbered variants', 'Nav', ['Nav', 'Nav (2)'], 'Nav (3)'],
  ])('keeps a name unique when it %s', (_case, base, existing, expected) => {
    expect(uniqueSetName(base, existing)).toBe(expected);
  });
});
