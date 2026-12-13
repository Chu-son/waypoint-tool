import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithStore } from '../../../test/render';
import { getAppState, PAST_WELCOME } from '../../../test/store';
import { t } from '../../../utils/i18n/translate';
import { GeneralTab } from './GeneralTab';

describe('GeneralTab language', () => {
  it('follows the system language by default (English in tests)', () => {
    renderWithStore(<GeneralTab />, PAST_WELCOME);

    expect(screen.getByRole('combobox', { name: 'Language' })).toHaveDisplayValue('Follow system (English)');
  });

  it('switches the interface to the chosen language at once, and keeps the choice', async () => {
    const { user } = renderWithStore(<GeneralTab />, PAST_WELCOME);

    await user.selectOptions(screen.getByRole('combobox', { name: 'Language' }), '日本語');

    expect(screen.getByRole('combobox', { name: '表示言語' })).toHaveDisplayValue('日本語');
    expect(getAppState().language).toBe('ja');
    // Text made outside components (notifications, dialogs) follows too.
    expect(t('settings.general.language')).toBe('表示言語');
    expect(document.documentElement.lang).toBe('ja');
  });

  it('goes back to following the system', async () => {
    const { user } = renderWithStore(<GeneralTab />, { ...PAST_WELCOME, language: 'ja' });

    await user.selectOptions(screen.getByRole('combobox', { name: '表示言語' }), 'システムに合わせる（English）');

    expect(screen.getByRole('combobox', { name: 'Language' })).toBeInTheDocument();
    expect(getAppState().language).toBe('system');
    expect(t('settings.general.language')).toBe('Language');
  });
});
