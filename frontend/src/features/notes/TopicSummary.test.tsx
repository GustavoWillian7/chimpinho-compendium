import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { NoteSummary } from './api';
import { TopicSummary } from './TopicSummary';

const item = (type: string, progress?: { done: number; total: number }) =>
  ({ id: type, type, progress }) as unknown as NoteSummary;

describe('TopicSummary', () => {
  it('soma os itens marcados de todas as checklists', () => {
    render(
      <TopicSummary
        notes={[
          item('checklist', { done: 1, total: 2 }),
          item('checklist', { done: 2, total: 2 }),
          item('note'),
        ]}
      />,
    );
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
  });

  it('esconde a barra quando não há itens de checklist', () => {
    render(<TopicSummary notes={[item('note'), item('checklist', { done: 0, total: 0 })]} />);
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText('Progresso total')).not.toBeInTheDocument();
  });
});
