import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { AIChatbot } from '@/components/AIChatbot';
import { LanguageProvider } from '@/contexts/LanguageContext';

const { invoke, answerAssistantApp } = vi.hoisted(() => ({ invoke: vi.fn(), answerAssistantApp: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/lib/assistant-school', () => ({ answerAssistantApp }));

afterEach(() => {
  cleanup();
  invoke.mockReset();
  answerAssistantApp.mockReset();
});

it('keeps explicitly scoped record lookups out of the general provider', async () => {
  answerAssistantApp.mockResolvedValueOnce({ reply: 'Réponse depuis WheelsUp' });
  render(<MemoryRouter><LanguageProvider><AIChatbot isAdmin /></LanguageProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Secrétaire' }));
  const composer = screen.getByRole('textbox', { name: 'Votre question' });
  fireEvent.click(screen.getByRole('button', { name: 'Action WheelsUp' }));
  expect(composer).toHaveValue('WheelsUp : ');
  fireEvent.change(composer, { target: { value: 'WheelsUp : Cherche l’élève « Test Fictif »' } });
  fireEvent.click(screen.getByRole('button', { name: 'Envoyer' }));
  expect(await screen.findByText('Réponse depuis WheelsUp')).toBeVisible();
  expect(answerAssistantApp).toHaveBeenCalledWith(expect.objectContaining({ area: 'students', target: 'Test Fictif' }), 'fr', true);
  expect(invoke).not.toHaveBeenCalled();
});

it('uses one composer and keeps school replies out of general conversation history', async () => {
  const question = 'What is a gear ratio?';
  const answer = 'A ratio between gear speeds.';
  invoke
    .mockResolvedValueOnce({ data: { source: 'gemini', reply: answer } })
    .mockResolvedValueOnce({ data: { source: 'school', reply: 'Élèves actifs : 4' } })
    .mockResolvedValueOnce({ data: { source: 'gemini', reply: 'For example, two to one.' } });

  render(<MemoryRouter><LanguageProvider><AIChatbot /></LanguageProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Ouvrir Secrétaire' }));
  const composer = screen.getByRole('textbox', { name: 'Votre question' });
  const send = screen.getByRole('button', { name: 'Envoyer' });

  fireEvent.change(composer, { target: { value: question } });
  fireEvent.keyDown(composer, { key: 'Enter' });
  expect(await screen.findByText(answer)).toBeVisible();
  expect(invoke).toHaveBeenNthCalledWith(1, 'ai-assistant', {
    body: expect.objectContaining({ mode: 'auto', message: question, history: [] }),
  });

  fireEvent.click(screen.getByRole('button', { name: 'Combien d’élèves actifs ?' }));
  expect(await screen.findByText('Élèves actifs : 4')).toBeVisible();
  expect(invoke).toHaveBeenNthCalledWith(2, 'ai-assistant', {
    body: expect.objectContaining({ topic: 'students', history: undefined }),
  });

  fireEvent.change(composer, { target: { value: 'Give me an example.' } });
  fireEvent.click(send);
  expect(await screen.findByText('For example, two to one.')).toBeVisible();
  expect(invoke).toHaveBeenNthCalledWith(3, 'ai-assistant', {
    body: expect.objectContaining({
      message: 'Give me an example.',
      history: [{ question, answer }],
    }),
  });
});
