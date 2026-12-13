export type AssistantTopic = 'students' | 'month' | 'exams' | 'payments';

const topics: readonly AssistantTopic[] = ['students', 'month', 'exams', 'payments'];

export function isAssistantTopic(value: unknown): value is AssistantTopic {
  return typeof value === 'string' && topics.some(topic => topic === value);
}

function normalizeQuestion(value: string): string {
  return value.normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/ـ/g, '')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function resolveAutomaticTopic(question: string): AssistantTopic | undefined {
  const text = normalizeQuestion(question);
  // In the combined chat, only direct lookups should interrupt a general conversation.
  if (/^(?:(?:combien (?:avons nous )?d |nombre d )?eleves? acti(?:fs?|ves?)(?: avons nous| y a t il)?|how many active students(?: do we have| are there)?|active students|قداش (?:عندنا )?(?:تلميذ|تلامذة) ناشط(?:ين)?)$/.test(text)) return 'students';
  if (/^(?:(?:quel est le )?(?:resume|bilan) (?:du mois|de ce mois|mensuel)|monthly summary|ملخص الشهر)$/.test(text)) return 'month';
  if (/^(?:prochains examens|quels examens sont (?:prevus|programmes)|quels sont les prochains examens|(?:what are (?:the |our )?)?upcoming exams|(?:وقتاش )?الامتحانات الجاية)$/.test(text)) return 'exams';
  if (/^(?:(?:combien de |nombre de )?paiements en attente|(?:how many )?pending payments(?: do we have)?|(?:قداش )?(?:دفوعات في الانتظار|الخلاص الباقي))$/.test(text)) return 'payments';
}

export function refersToSchoolRecords(question: string): boolean {
  const text = normalizeQuestion(question);
  if (/\b(?:numero de telephone|adresse e mail|adresse email) (?:de|d|des)\b|الدوسيه متاع|الدوسي متاع/.test(text)) return true;
  const lookup = /\b(?:affiche|cherche|combien|consulte|donne|liste|montre|quand|quel(?:le)?s?|qui|retrouve|find|list|show|how many|what is|who|when)\b|قداش|وقتاش|وريني|عطيني/.test(text);
  return lookup && /\b(?:(?:nos|mes|notre|mon) (?:planning|paiements?|eleves?|examens?|lecons?|inscriptions?)|(?:our|my) (?:school records|student records|student database|lesson schedule|registered students|pending payments)|dossier (?:de|d) l eleve)\b|تلامذتنا|خلاصاتنا/.test(text);
}

export function resolveAssistantTopic(question: string): AssistantTopic | undefined {
  const text = normalizeQuestion(question);
  // The available shortcuts use fixed time periods and return counts for payments.
  if (/\b(?:montant|euros?|dollars?|dt|tnd|dinars?|amount|hier|demain|derniers?|last month|semaine|week|annee|year)\b|مبلغ|دينار|البارح|غدوة|الأسبوع|اسبوع|الشهر (?:اللي فات|الفايت)|عام/.test(text) ||
      /\b\d{1,4}\b/.test(text)) return;

  const students = /\b(?:eleves?|students?)\b|تلميذ|تلامذ[ةه]|طلبة/.test(text) &&
    /\b(?:actifs?|actives?)\b|ناشط|نشط/.test(text);
  const month = /\b(?:resume|bilan|statistiques?) (?:de ce mois|du mois|mensuel(?:les?)?)\b|\bmonthly (?:summary|report)\b|ملخص الشهر|احصائيات الشهر|حصيلة الشهر/.test(text);
  const exams = /\b(?:examens?|exams?)\b|امتحان/.test(text) &&
    /\b(?:prochains?|prochaines?|avenir|prevus?|prevues?|programmes?|programmees?|upcoming|scheduled)\b|الجا[يةي]|القادم|مبرمج/.test(text);
  const payments = /\bimpayes?\b|\bunpaid\b|(?:الخلاص|الدفوعات) الباقي/.test(text) ||
    (/\b(?:paiements?|payments?)\b|دفوعات|الخلاص|مدفوعات/.test(text) &&
      /\b(?:en attente|non (?:regles?|payes?)|pending|unpaid)\b|في الانتظار|مازال|ما تخلص/.test(text));

  const matches: AssistantTopic[] = [];
  if (students) matches.push('students');
  if (month) matches.push('month');
  if (exams) matches.push('exams');
  if (payments) matches.push('payments');
  if (matches.length === 1) return matches[0];
}
