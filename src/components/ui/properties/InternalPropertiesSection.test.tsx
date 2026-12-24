import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { InternalPropertiesSection } from './InternalPropertiesSection';
import { renderWithStore } from '../../../test/render';
import { getAppState, PAST_WELCOME } from '../../../test/store';

const props = {
  viewerTitle: 'Layer Plugin Data',
  modalTitle: 'Custom Layer: A',
  modalSubtitle: 'Plugin: p1',
};

describe('InternalPropertiesSection', () => {
  it('shows the plugin data and opens it in the full-screen dialog', async () => {
    const data = { seed: 42 };
    const { user } = renderWithStore(<InternalPropertiesSection data={data} {...props} />, PAST_WELCOME);

    expect(screen.getByText('Internal Properties')).toBeInTheDocument();
    expect(screen.getByText('Layer Plugin Data')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open in Full-Screen Dialog/ }));

    expect(getAppState().pluginDataModalState).toEqual({
      isOpen: true,
      title: 'Custom Layer: A',
      subtitle: 'Plugin: p1',
      data,
    });
  });

  it('tells the user when there is no plugin data', () => {
    renderWithStore(<InternalPropertiesSection data={{}} {...props} />, PAST_WELCOME);

    expect(screen.getByText('No internal properties (plugin_data).')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open in Full-Screen Dialog/ })).not.toBeInTheDocument();
  });

  it('shows Japanese text when the language is Japanese', () => {
    renderWithStore(<InternalPropertiesSection data={{}} {...props} />, { ...PAST_WELCOME, language: 'ja' });

    expect(screen.getByText('内部プロパティ')).toBeInTheDocument();
  });

  it('renders nothing for empty data when hideWhenEmpty is set', () => {
    renderWithStore(<InternalPropertiesSection data={undefined} {...props} hideWhenEmpty />, PAST_WELCOME);

    expect(screen.queryByText('Internal Properties')).not.toBeInTheDocument();
  });
});
