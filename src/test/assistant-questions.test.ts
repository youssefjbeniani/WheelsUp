import { describe, expect, it } from 'vitest';
import { isAssistantTopic, refersToSchoolRecords, resolveAssistantTopic, resolveAutomaticTopic } from '../../supabase/functions/ai-assistant/questions';
import { readAssistantHistory } from '../../supabase/functions/ai-assistant/conversation';

describe('typed school assistant questions', () => {
  it.each([
    ['Combien d’élèves actifs avons-nous ?', 'students'],
    ['élèves ACTIVES', 'students'],
    ['قدّاش عندنا تلميذ ناشط؟', 'students'],
    ['Quel est le bilan mensuel ?', 'month'],
    ['ملخّص الشهر', 'month'],
    ['Quels examens sont programmés ?', 'exams'],
    ['وقتاش الامتحانات الجاية؟', 'exams'],
    ['Combien de paiements en attente ?', 'payments'],
    ['قداش دفوعات في الانتظار؟', 'payments'],
  ])('matches %s to the relevant school query', (question, topic) => {
    expect(resolveAssistantTopic(question)).toBe(topic);
  });

  it.each([
    'Élèves',
    'Quel est le montant des paiements en attente ?',
    'Bilan du mois de 2025',
    'Prochains examens et paiements en attente',
    'Examens prévus demain',
    'Bonjour',
  ])('leaves %s to the assistant’s general response', question => {
    expect(resolveAssistantTopic(question)).toBeUndefined();
  });

  it('accepts only the four implemented shortcuts', () => {
    expect(isAssistantTopic('month')).toBe(true);
    expect(isAssistantTopic('unknown')).toBe(false);
  });
});

describe('combined assistant routing', () => {
  it.each([
    ['Combien d’élèves actifs avons-nous ?', 'students'],
    ['قداش دفوعات في الانتظار؟', 'payments'],
    ['What are our upcoming exams?', 'exams'],
    ['Quel est le bilan mensuel ?', 'month'],
  ])('routes a direct school lookup without Gemini: %s', (question, topic) => {
    expect(resolveAutomaticTopic(question)).toBe(topic);
  });

  it.each([
    'How do students prepare for upcoming exams?',
    'Rédige un message à mes élèves pour les préparer aux examens.',
    'Write a polite reminder about pending payments.',
  ])('keeps a general question in chat: %s', question => {
    expect(resolveAutomaticTopic(question)).toBeUndefined();
    expect(refersToSchoolRecords(question)).toBe(false);
  });

  it('keeps a direct records lookup within the school assistant', () => {
    const question = 'Affiche les coordonnées de nos élèves.';
    expect(resolveAutomaticTopic(question)).toBeUndefined();
    expect(refersToSchoolRecords(question)).toBe(true);
  });

  it('bounds history and drops exchanges containing common private identifiers', () => {
    const kept = { question: 'What is a gear ratio?', answer: 'A ratio between gear speeds.' };
    expect(readAssistantHistory([
      { question: 'Older question', answer: 'Older answer' },
      { question: 'Contact test@example.test', answer: 'Sample' },
      { question: 'Example', answer: 'Contact 25 123 456' },
      kept,
    ])).toEqual([kept]);
  });

  it('drops school record references from either side of provider history', () => {
    expect(readAssistantHistory([
      { question: 'Affiche les coordonnées de nos élèves.', answer: 'Je peux vérifier.' },
      { question: 'Continue.', answer: 'Affiche les coordonnées de nos élèves.' },
      { question: 'What is a gear ratio?', answer: 'A ratio between gear speeds.' },
    ])).toEqual([{ question: 'What is a gear ratio?', answer: 'A ratio between gear speeds.' }]);
  });
});
