import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { PageSection } from './PageSection';

describe('PageSection', () => {
  it('is a named region whose heading (with its actions) stays at the top of the scroll area', () => {
    render(
      <PageSection title="Global Fields" description="Project-wide values" actions={<button>Add</button>}>
        <p>Contents</p>
      </PageSection>,
    );

    const region = screen.getByRole('region', { name: 'Global Fields' });
    const heading = within(region).getByRole('heading', { name: 'Global Fields' });
    const bar = heading.closest('[data-section-heading]');
    expect(bar).toHaveClass('sticky', 'top-0');
    expect(within(bar as HTMLElement).getByRole('button', { name: 'Add' })).toBeInTheDocument();
    expect(within(bar as HTMLElement).getByText('Project-wide values')).toBeInTheDocument();
    // The contents are outside the heading, so they scroll beneath it.
    expect(bar).not.toContainElement(screen.getByText('Contents'));
  });

  it('does not clip with overflow: hidden, which would stop the heading from sticking', () => {
    render(
      <PageSection title="Card">
        <p>Contents</p>
      </PageSection>,
    );

    const region = screen.getByRole('region', { name: 'Card' });
    expect(region).not.toHaveClass('overflow-hidden');
    expect(region).toHaveClass('overflow-clip');
  });
});
