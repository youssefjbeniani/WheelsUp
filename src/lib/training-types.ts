import type { TranslationKeys } from './i18n';

export const examTypes = ['theory', 'practical', 'parking'] as const;
export const lessonTypes = ['theory', 'practical', 'exam_prep', 'parking'] as const;

export function examTypeLabel(type: string, labels: TranslationKeys['exams']) {
  const knownType = examTypes.find(value => value === type);
  return knownType ? labels[knownType] : type;
}

export function lessonTypeLabel(type: string | null, labels: TranslationKeys['schedule']) {
  const knownType = lessonTypes.find(value => value === type);
  if (knownType === 'exam_prep') return labels.examPrep;
  return knownType ? labels[knownType] : type ?? labels.practical;
}
