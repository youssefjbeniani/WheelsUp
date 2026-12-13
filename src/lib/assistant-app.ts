import { addDays, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import type { Tables } from '@/integrations/supabase/types';
import { schoolDate } from '@/lib/school';

export const assistantAreas = {
  dashboard: { path: '/', label: 'Tableau de bord', tn: 'لوحة المتابعة', terms: /tableau de bord|dashboard|لوحة (?:التحكم|المتابعة)/ },
  students: { path: '/students', label: 'Élèves', tn: 'التلامذة', terms: /eleves?|students?|(?:ال)?(?:تلميذ|تلامذ[ةه])/ },
  instructors: { path: '/instructors', label: 'Moniteurs', tn: 'المعلّمين', terms: /moniteur(?:s|rices?)?|instructors?|(?:ال)?معلم(?:ين)?/ },
  vehicles: { path: '/vehicles', label: 'Véhicules', tn: 'الكراهب', terms: /vehicules?|vehicles?|(?:voiture|car)s?|(?:ال)?(?:كراهب|كرهبة)/ },
  lessons: { path: '/schedule', label: 'Planning', tn: 'البرنامج', terms: /planning|lecons?|lessons?|(?:ال)?(?:حصص|حصة|برنامج)|schedule(?! (?:an?|the)\b)/ },
  exams: { path: '/exams', label: 'Examens', tn: 'الامتحانات', terms: /examens?|exams?|(?:ال)?امتحان(?:ات)?/ },
  payments: { path: '/payments', label: 'Paiements', tn: 'الخلاص', terms: /paiements?|payments?|reglements?|(?:ال)?(?:خلاص(?:ات)?|دفوعات)/ },
  expenses: { path: '/expenses', label: 'Dépenses', tn: 'المصاريف', terms: /depenses?|expenses?|(?:ال)?(?:مصاريف|مصروف)/ },
  leads: { path: '/leads', label: 'Prospects', tn: 'المترشّحين', terms: /prospects?|leads?|preinscriptions?|(?:ال)?مترشح(?:ين)?|مطالب الترسيم/ },
  analytics: { path: '/analytics', label: 'Statistiques', tn: 'الإحصائيات', terms: /statistiques?|analytics|revenue|revenus?|chiffre d affaires|bilan|rapport|احصائيات/ },
  settings: { path: '/settings', label: 'Paramètres', tn: 'الإعدادات', terms: /parametres?|settings|profil|profile|logo|tarifs?|pricing|password|mot de passe|theme|mode sombre|mode clair|dark mode|light mode|notifications?|preferences?|اعدادات|كلمة السر/ },
  documents: { path: '/students', label: 'Documents', tn: 'الوثايق', terms: /documents?|pieces justificatives|(?:ال)?(?:وثائق|وثايق|وثيقة)/ },
} as const;

export type AssistantArea = keyof typeof assistantAreas;
export type RecordArea = 'students' | 'instructors' | 'vehicles' | 'lessons' | 'exams' | 'payments' | 'expenses' | 'leads';
export type FormArea = Exclude<RecordArea, 'leads'>;
export type RecordOperation = 'remove' | 'archive' | 'convert' | 'contact';
export type AppIntent = 'help' | 'open' | 'list' | 'count' | 'create' | 'edit' | RecordOperation;
export type SettingsTab = 'profile' | 'preferences' | 'branding' | 'school' | 'pricing' | 'notifications';

export type AssistantForm = {
  [Area in FormArea]: { kind: 'form'; area: Area; id?: string; record?: Partial<Tables<Area>> };
}[FormArea];

export type AssistantAppAction =
  | AssistantForm
  | { kind: 'open'; path: string }
  | { kind: 'record'; area: RecordArea; operation: RecordOperation; id: string; recordLabel: string }
  | { kind: 'theme'; dark: boolean };

export interface AssistantAppReply {
  reply: string;
  actions?: { key: string; label: string; action: AssistantAppAction }[];
  studentId?: string;
}

export interface AssistantAppRequest {
  area?: AssistantArea;
  intent: AppIntent;
  target: string;
  status?: string;
  from?: string;
  to?: string;
  tab?: SettingsTab;
  dark?: boolean;
  detail?: boolean;
  upcoming?: boolean;
  amount?: number;
  time?: string;
  studentId?: string;
  score?: number;
}

const recordAreas: readonly AssistantArea[] = ['students', 'instructors', 'vehicles', 'lessons', 'exams', 'payments', 'expenses', 'leads'];
const areaKeys = Object.keys(assistantAreas) as AssistantArea[];
const nameMarkers = /\b(?:nomme[es]?|named|pour|for|de|du|d un|d une|d|avec|with)\b\s+|متاع\s+|اسمو\s+/i;
const relativeDates = /\b(?:aujourd hui|today|demain|tomorrow|hier|yesterday|cette semaine|semaine prochaine|this week|next week|ce mois|mois dernier|this month|last month)\b|اليوم|غدوة|البارح/;
const studentReference = /\b(?:ses|son|sa|her|his|their)\b|متاعو|متاعها/;

export function normalizeAppText(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').replace(/ـ/g, '').replace(/ى/g, 'ي').toLowerCase();
}

function originalOffset(value: string, normalizedOffset: number) {
  let normalizedLength = 0;
  let offset = 0;
  for (const character of value) {
    normalizedLength += normalizeAppText(character).length;
    if (normalizedLength > normalizedOffset) break;
    offset += character.length;
  }
  return offset;
}

function firstArea(text: string, intent: AppIntent): { area: AssistantArea; match: RegExpMatchArray } | undefined {
  if (intent === 'open') {
    const match = text.match(/\b(?:documents?|pieces justificatives)\b|(?:ال)?(?:وثائق|وثايق)/);
    if (match) return { area: 'documents', match };
  }
  const candidates = areaKeys.flatMap(area => {
    const term = assistantAreas[area].terms.source;
    const match = text.match(new RegExp(`(?<![\\p{L}])(?:${term})(?![\\p{L}])`, 'u'));
    return match ? [{ area, match }] : [];
  });
  return candidates.sort((a, b) => (a.match.index ?? 0) - (b.match.index ?? 0))[0];
}

export function parseAssistantAppRequest(prompt: string, studentId?: string, today = schoolDate()): AssistantAppRequest | undefined {
  const original = prompt.trim().normalize('NFC');
  const text = normalizeAppText(original).replace(/[’'-]/g, ' ');
  const explicit = /(?:^\/app\b)|\bwheels\s*up\b|\b(?:dans l app|dans l application|in the app|dans (?:notre|mon) auto ecole)\b/.test(text);
  const start = text.replace(/^\/app\s*/i, '').replace(/^wheels\s*up\s*[:,]?\s*/, '')
    .replace(/^(?:peux tu |pourrais tu |est ce que tu peux |can you |please |stp |s il te plait |je veux |i want to )+/, '');
  const matchIntent = (pattern: RegExp) => pattern.test(start);
  let intent: AppIntent = 'list';
  if (matchIntent(/^(?:comment|how (?:do|can|to)|aide|help|ou (?:est|trouver)|where)/)) intent = 'help';
  else if (matchIntent(/^(?:ajoute|ajouter|cree|creer|nouveau|nouvelle|new|add|create|planifie|programme|schedule (?:an?|the)|book|enregistre|record)\b/) || /^(?:زيد|سجل|برمج)\s/.test(start)) intent = 'create';
  else if (matchIntent(/^(?:modifie|modifier|change|update|edit|corrige|marque|mark|renseigne|reporte|rembourse|refund|arrete|active|desactive|reset|reinitialise)\b|^بدل\s/)) intent = 'edit';
  else if (matchIntent(/^(?:supprime|supprimer|annule|annuler|retire|delete|remove|cancel)\b|^فسخ\s/)) intent = 'remove';
  else if (matchIntent(/^(?:archive|archiver|desactive|deactivate|archive)\b|^ارشف\s/)) intent = 'archive';
  else if (matchIntent(/^(?:convertis|convertir|convert)\b|^حول\s/)) intent = 'convert';
  else if (matchIntent(/^(?:marque|marquer)\s+(?:comme )?contacte|^mark\s+(?:as )?contacted/)) intent = 'contact';
  else if (matchIntent(/^(?:ouvre|ouvrir|va (?:a|aux?)|open|go to|affiche (?:la page|l onglet)|حل|افتح)(?:\s|$)/) || /^telecharge.*\bdocument/.test(start)) intent = 'open';
  else if (matchIntent(/^(?:combien|nombre|how many|count|total|قداش)(?:\s|$)/)) intent = 'count';
  let entity = firstArea(text, intent);
  const studentFollowUp = studentId && studentReference.test(text) && entity !== undefined
    && ['lessons', 'exams', 'payments', 'documents'].includes(entity.area);
  const financeReport = /\b(?:chiffre d affaires|revenu(?:s)?|revenue|benefices?|bilan financier|finance report|recettes)\b/.test(text);
  if (financeReport && !entity) entity = { area: 'analytics', match: text.match(/\S+/)! };
  const appLookup = /^(?:liste|affiche|montre|cherche|trouve|donne moi|list|show|find|look up|search|quels?|quelles?|qui|quel est|quand|what|when|who|وريني|عطيني|لوج|شوف)(?:\s|$)/.test(start);
  const recordContext = /\b(?:nos|notre|mes|mon|our|my|en attente|pending|programmes?|upcoming|a venir|aujourd hui|today|actifs?|active|disponibles?|available|ecole|school|fiche|dossier)\b|متاعنا|الجاية/.test(text);
  const createsAppRecord = intent === 'create' && !/\b(?:exemple|fictif|example|fictional|message|texte|code|script)\b/.test(start);
  const writes = ['edit', 'remove', 'archive', 'convert', 'contact'].includes(intent) || createsAppRecord;
  const beforeEntity = entity ? start.slice(0, start.indexOf(entity.match[0])) : '';
  const scopedCount = intent === 'count' && /^(?:how many|count|total|combien(?: y a t il)?|nombre|قداش)(?: (?:de|d|des|du|of|the|our|nos|en|active|available|pending|عندنا|فما|من))*\s*$/.test(beforeEntity);
  const tunisianArea = entity && /\p{Script=Arabic}/u.test(entity.match[0])
    && text.replace(/[؟?]+$/, '').trim() === entity.match[0];
  if (!explicit && !studentFollowUp && (!entity || !(writes || scopedCount || intent === 'open' || financeReport ||
    (intent === 'help' && (recordContext || ['settings', 'dashboard', 'documents'].includes(entity.area))) ||
    (appLookup && (recordContext || !/\b(?:what is|qui est|qu est ce|definition|example|exemple)\b/.test(start))) || tunisianArea ||
    ((relativeDates.test(text) || entity.area === 'settings') && (entity.match.index ?? 0) === 0) ||
    /^\s*(?:les |the )?(?:prochains |upcoming )?(?:eleves|moniteurs|vehicules|planning|examens|paiements|depenses|prospects|statistiques|parametres)(?: (?:actifs|en attente|disponibles|a venir))?\s*\??$/.test(text)))) return;

  let area = entity?.area;
  if (!area) return { intent: 'help', target: '' };
  if (area === 'students' && /\b(?:dossier|fiche|profile)\b/.test(text) && intent === 'list') intent = 'open';
  if (intent === 'create' || intent === 'edit' || intent === 'remove' || intent === 'archive' || intent === 'convert' || intent === 'contact') {
    if (/\b(?:marque|mark)\b.*\b(?:contacte|contacted)\b/.test(text) && area === 'leads') intent = 'contact';
  }
  if (financeReport && intent !== 'open' && (intent === 'list' || intent === 'count')) area = 'analytics';
  const rawTail = original.slice(originalOffset(original, (entity.match.index ?? 0) + entity.match[0].length));
  // Remove accents in the matcher while keeping the original name in the result.
  const tail = rawTail.replace(/^\p{M}+/u, '').trim();
  const marker = tail.match(/\b(?:nommé[es]?|named|pour|for)\s+(?:l['’]élève\s+|student\s+)?|اسمو\s+/i) ?? tail.match(nameMarkers);
  const quoted = original.match(/[«"“]([^»"”]+)[»"”]/u)?.[1];
  let target = (quoted ?? (marker ? tail.slice((marker.index ?? 0) + marker[0].length) : tail)).normalize('NFC')
    .replace(/[؟?!.,]+$/, '').trim()
    .replace(/^(?:l['’]élève|(?:un |une |a |the )?student)\s+/i, '')
    .replace(/^(?:a venir|upcoming|en attente|pending|actifs?|actives?|active|disponibles?|available|scheduled|prevus?|programmes?|today|aujourd’hui|aujourd'hui|الجاية|ناشط(?:ين)?|في الانتظار)(?:\s|$)/i, '')
    .replace(/\b(?:dans (?:l.app|wheels\s*up)|in (?:the app|wheels\s*up))\b.*$/i, '')
    .replace(/[؟?!.,]+$/, '').trim();
  if (area === 'leads' && intent === 'contact') target = target.replace(/\s+(?:(?:comme|as)\s+)?(?:contacté|contacte|contacted)$/i, '').trim();
  if (area === 'leads' && intent === 'convert') target = target.replace(/\s+(?:en (?:un |une )?élève|(?:to|into) (?:a )?student)$/i, '').trim();
  if (/^(?:de l['’]ecole|de l['’]auto.ecole|avons.nous|are there|do we have|we have|dans l['’]application)$/i.test(normalizeAppText(target))) target = '';

  const status = /\b(?:rembourses?|rembourse|refund(?:ed)?)\b/.test(text) ? 'refunded'
    : /\b(?:en attente|pending|impayes?)\b|في الانتظار/.test(text) ? 'pending'
    : /\b(?:inactifs?|inactive|archives?)\b/.test(text) ? 'inactive'
    : /\b(?:actifs?|actives?|active)\b|ناشط/.test(text) ? 'active'
    : /\b(?:disponibles?|available)\b/.test(text) ? 'available'
    : /\b(?:termines?|completed|encaisses?|recus?)\b/.test(text) ? 'completed'
    : /\b(?:reussis?|passed)\b/.test(text) ? 'pass'
    : /\b(?:echoues?|failed)\b/.test(text) ? 'fail'
    : undefined;
  const dates: string[] = original.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (dates.length && target.includes(dates[0])) target = target.replace(/\s*(?:le |on |du )?\d{4}-\d{2}-\d{2}.*$/i, '').trim();
  const amount = original.match(/\b(\d+(?:[.,]\d{1,3})?)\s*(?:TND|DT|dinars?)\b/i)?.[1];
  const time = original.match(/\b([01]?\d|2[0-3])[:h]([0-5]\d)\b/i);
  const score = text.match(/\b(?:score|note)\s*(?:de|is|at|a)?\s*(\d{1,3})(?!\d)/)?.[1];
  if (intent === 'edit' && (area === 'exams' || area === 'lessons' || area === 'payments')) {
    target = target.replace(/\s+(?:(?:comme|as)\s+)?(?:réussi|reussi|passed|échoué|echoue|failed|terminé|termine|completed|remboursé|rembourse|refunded)\b.*$/i, '').trim();
  }
  const period = text.match(relativeDates);
  if (!dates.length && period) {
    const day = parseISO(today);
    const word = period[0];
    const iso = (date: Date) => format(date, 'yyyy-MM-dd');
    if (/semaine|week/.test(word)) {
      const monday = startOfWeek(addDays(day, /prochaine|next/.test(word) ? 7 : 0), { weekStartsOn: 1 });
      dates.push(iso(monday), iso(addDays(monday, 6)));
    } else if (/mois|month/.test(word)) {
      const month = /dernier|last/.test(word) ? addDays(startOfMonth(day), -1) : day;
      dates.push(iso(startOfMonth(month)), iso(endOfMonth(month)));
    } else {
      dates.push(iso(addDays(day, /demain|tomorrow|غدوة/.test(word) ? 1 : /hier|yesterday|البارح/.test(word) ? -1 : 0)));
    }
    const targetPeriod = normalizeAppText(target).replace(/[’'-]/g, ' ').match(relativeDates);
    if (targetPeriod) target = target.slice(0, targetPeriod.index)
      .replace(/\b(?:de|pour|le|du|on|for)\s*$/i, '').trim();
  }
  const tab = /\b(?:tarifs?|pricing|prix)\b/.test(text) ? 'pricing'
    : /\bnotifications?\b/.test(text) ? 'notifications'
    : /\b(?:logo|couleurs?|branding|identite)\b/.test(text) ? 'branding'
    : /\b(?:theme|preferences?|dark mode|light mode|mode sombre|mode clair|langue|language)\b/.test(text) ? 'preferences'
    : /\b(?:ecole|school|horaires?|duree|capacity|capacite)\b/.test(text) ? 'school'
    : undefined;
  const dark = area === 'settings' && intent === 'edit' && /\b(?:dark mode|light mode|mode sombre|mode clair)\b/.test(text)
    ? /\b(?:dark mode|mode sombre)\b/.test(text)
    : undefined;
  return { area, intent, target: studentFollowUp ? '' : target.slice(0, 160), status, from: dates[0], to: dates[1], tab, dark,
    upcoming: /\b(?:prochains?|upcoming|a venir)\b|الجاية/.test(text),
    amount: amount ? Number(amount.replace(',', '.')) : undefined,
    time: time ? time[1].padStart(2, '0') + ':' + time[2] : undefined,
    studentId: studentFollowUp ? studentId : undefined,
    score: score ? Number(score) : undefined,
    detail: /\b(?:contact|email|telephone|adresse|details?|fiche|dossier|score|progression|progress|balance|solde)\b/.test(text) };
}

export function isRecordArea(area: AssistantArea): area is RecordArea {
  return recordAreas.includes(area);
}

export function allowsAssistantAction(area: RecordArea, operation: 'create' | 'edit' | RecordOperation, admin: boolean): boolean {
  if (operation === 'contact' || operation === 'convert') return area === 'leads';
  if (operation === 'archive') return area === 'leads' || (admin && ['students', 'instructors', 'vehicles'].includes(area));
  if (operation === 'remove') return admin;
  if (area === 'leads') return operation === 'edit';
  return admin || !(['instructors', 'expenses'].includes(area) || (operation === 'edit' && area === 'payments'));
}
