import { describe, expect, it } from 'vitest';
import { allowsAssistantAction, parseAssistantAppRequest } from '@/lib/assistant-app';

describe('WheelsUp assistant requests', () => {
  it.each([
    ['Cherche l’élève « Marie Dupont »', 'students', 'list', 'Marie Dupont'],
    ['Open the student documents for Marie Dupont', 'documents', 'open', 'Marie Dupont'],
    ['لوّج على التلميذ مريم بن سالم', 'students', 'list', 'مريم بن سالم'],
    ['قداش عندنا من تلامذة ناشطين؟', 'students', 'count', ''],
    ['شوف المصاريف', 'expenses', 'list', ''],
    ['Convertis le prospect Amine Mansour', 'leads', 'convert', 'Amine Mansour'],
    ['Convert lead Amine Mansour to a student', 'leads', 'convert', 'Amine Mansour'],
    ['Mark prospect Amine Mansour as contacted', 'leads', 'contact', 'Amine Mansour'],
    ['Schedule an exam for Marie Dupont on 2026-11-30', 'exams', 'create', 'Marie Dupont'],
    ['Annule le paiement de Marie Dupont', 'payments', 'remove', 'Marie Dupont'],
    ['Combien de paiements en attente?', 'payments', 'count', ''],
    ['Quels sont les prochains examens ?', 'exams', 'list', ''],
    ['كمّل', undefined, undefined, undefined],
  ])('routes %s to the intended section', (prompt, area, intent, target) => {
    const command = parseAssistantAppRequest(prompt);
    if (!area) expect(command).toBeUndefined();
    else expect(command).toMatchObject({ area, intent, target });
  });

  it('reads a school calendar period without turning the date into a name', () => {
    expect(parseAssistantAppRequest('Planning de cette semaine', undefined, '2026-11-26')).toMatchObject({
      area: 'lessons', from: '2026-11-23', to: '2026-11-29', target: '',
    });
  });

  it('uses the matching student for a private follow-up', () => {
    expect(parseAssistantAppRequest('Et ses paiements ?', 'student-a')).toMatchObject({
      area: 'payments', studentId: 'student-a', target: '',
    });
  });

  it('keeps ordinary questions available and calls out unsupported app requests in-app', () => {
    expect(parseAssistantAppRequest('Explain how a gearbox works.')).toBeUndefined();
    expect(parseAssistantAppRequest('How many hours does a student need to practice?')).toBeUndefined();
    expect(parseAssistantAppRequest('WheelsUp : what can you do?')).toMatchObject({ intent: 'help' });
  });

  it('keeps administrator-only actions out of instructor sessions', () => {
    expect(allowsAssistantAction('expenses', 'create', false)).toBe(false);
    expect(allowsAssistantAction('payments', 'remove', false)).toBe(false);
    expect(allowsAssistantAction('students', 'archive', false)).toBe(false);
    expect(allowsAssistantAction('lessons', 'create', false)).toBe(true);
    expect(allowsAssistantAction('leads', 'convert', false)).toBe(true);
  });
});
