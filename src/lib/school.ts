import { z } from 'zod';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Tunis', year: 'numeric', month: '2-digit', day: '2-digit',
});
const timeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Tunis', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

export const schoolDate = (date = new Date()) => dateFormatter.format(date);
export const schoolTime = (date = new Date()) => timeFormatter.format(date);
export const formatTnd = (value: number, language: 'fr' | 'tn' = 'fr') =>
  new Intl.NumberFormat(language === 'tn' ? 'ar-TN' : 'fr-TN', { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(value) + (language === 'tn' ? ' د.ت' : ' TND');

export const passRateFromCounts = (passed: number, failed: number) => {
  const decided = passed + failed;
  return decided ? Math.round(passed * 100 / decided) : null;
};

export const passRate = (exams: { result: string | null }[]) => passRateFromCounts(
  exams.filter(exam => exam.result === 'pass').length,
  exams.filter(exam => exam.result === 'fail').length,
);

export const phoneNumber = z.string().trim().max(26)
  .regex(/^\+?[\d ().-]+$/, 'Numéro de téléphone invalide')
  .transform(value => value.replace(/[ ().-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Entrez entre 8 et 15 chiffres'));

export const positiveMoney = z.string().trim().regex(/^\d{1,7}(?:\.\d{1,3})?$/, 'Saisissez un montant avec au plus 3 décimales')
  .refine(value => Number(value) > 0, 'Le montant doit être supérieur à zéro');
