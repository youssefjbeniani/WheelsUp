import { expect, it } from 'vitest';
import { errorMessage, UserFacingError } from '@/lib/errors';

it('keeps database diagnostics out of French and Tunisian messages', () => {
  const details = { code: 'XX000', message: 'Diagnostic interne: dossier تلميذ test' };
  expect(errorMessage(details)).toBe('Une erreur s’est produite. Réessayez.');
  expect(errorMessage(details, 'tn')).toBe('صار مشكل. عاود جرّب.');
  expect(errorMessage({ code: '42501', message: 'Permission detail' })).toBe('Action non autorisée.');
});

it('keeps known booking messages and explicitly localized form errors', () => {
  const insurance = { code: '23514', message: 'Renseignez une assurance valable à la date du cours.' };
  expect(errorMessage(insurance)).toBe(insurance.message);
  expect(errorMessage(insurance, 'tn')).toBe('حطّ تأمين مازال صالح نهار الحصّة.');
  expect(errorMessage(new UserFacingError('Form validation'))).toBe('Form validation');
});
