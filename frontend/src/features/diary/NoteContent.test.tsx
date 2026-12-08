import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { NoteContent } from './NoteContent';

describe('NoteContent: links [[...]]', () => {
  it('liga ao destino com o título atual e risca o apagado', () => {
    render(
      <MemoryRouter>
        <NoteContent
          content={{
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'itemLink', attrs: { id: 'n2', label: 'Antigo' } },
                  { type: 'itemLink', attrs: { id: 'n3', label: 'Sumiu' } },
                  { type: 'itemLink', attrs: { id: 'n4', label: 'Sem situação' } },
                ],
              },
            ],
          }}
          links={[
            { id: 'n2', title: 'Cavalos', type: 'note', deleted: false },
            { id: 'n3', title: null, type: null, deleted: true },
          ]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Cavalos' })).toHaveAttribute('href', '/notes/n2');
    expect(screen.getByText('Sumiu').tagName).toBe('S');
    // Sem situação conhecida: usa o nome guardado no link.
    expect(screen.getByRole('link', { name: 'Sem situação' })).toHaveAttribute('href', '/notes/n4');
  });
});
