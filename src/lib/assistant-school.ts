import { addDays, format, isValid, parseISO, subDays } from 'date-fns';
import { supabase } from '@/integrations/supabase/client';
import { formatTnd, schoolDate } from '@/lib/school';
import { expenseCategories } from '@/lib/expense-categories';
import {
  allowsAssistantAction, assistantAreas, isRecordArea,
} from './assistant-app';
import type {
  AssistantAppReply, AssistantAppRequest, AssistantForm, RecordArea,
} from './assistant-app';

type Language = 'fr' | 'tn';
type Row = { id: string; [column: string]: unknown };
type Actions = NonNullable<AssistantAppReply['actions']>;
interface RecordQuery extends PromiseLike<{ data: Row[] | null; error: unknown; count: number | null }> {
  eq(column: string, value: string): RecordQuery;
  gte(column: string, value: string): RecordQuery;
  lte(column: string, value: string): RecordQuery;
  lt(column: string, value: string): RecordQuery;
  in(column: string, values: string[]): RecordQuery;
  or(filters: string): RecordQuery;
  order(column: string, options?: { ascending: boolean }): RecordQuery;
  limit(size: number): RecordQuery;
}
const maxResults = 6;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

const help = {
  dashboard: ['Le tableau de bord résume les élèves, les véhicules, les séances à venir et les indicateurs de l’école.', 'لوحة التحكّم فيها ملخّص التلامذة والكراهب والحصص.'],
  students: ['Cherchez un élève par nom, téléphone ou email. Sa fiche regroupe ses coordonnées, sa progression, ses examens, ses paiements et ses documents.', 'لوّج على التلميذ بالاسم أو التليفون. في الملف تلقى التقدّم والامتحانات والخلاص والوثائق.'],
  instructors: ['Consultez les moniteurs et leurs spécialités. Les administrateurs peuvent ajouter, modifier et archiver un moniteur.', 'شوف المعلّمين واختصاصاتهم. الإدارة تنجّم تزيد وتبدّل وتأرشف.'],
  vehicles: ['Cherchez un véhicule par plaque, marque ou modèle. Vous pouvez consulter son état, son kilométrage et ses échéances.', 'لوّج على الكرهبة بالترقيم أو الماركة وشوف حالتها والصيانة.'],
  lessons: ['Dans le planning, vous pouvez chercher les leçons par élève et par date. Pour planifier une leçon, vérifiez l’élève, l’horaire, le moniteur et le véhicule.', 'في البرنامج تنجّم تلوّج على الحصّة بالتلميذ والتاريخ وتبرمج حصّة جديدة.'],
  exams: ['Consultez les dates et les résultats, programmez un examen ou ouvrez un examen pour saisir son résultat.', 'شوف مواعيد ونتائج الامتحانات، برمج امتحان ولا سجّل النتيجة.'],
  payments: ['Cherchez un paiement par élève ou numéro de reçu. Les administrateurs peuvent modifier, annuler ou enregistrer un remboursement.', 'لوّج على الخلاص بالتلميذ أو بالوصل. الإدارة تنجّم تبدّل وتلغي وتسجّل استرجاع.'],
  expenses: ['Consultez, ajoutez ou modifiez les dépenses par catégorie, montant et date.', 'شوف وزيد وبدّل المصاريف حسب الصنف والمبلغ والتاريخ.'],
  leads: ['Consultez les demandes d’inscription. Vous pouvez marquer un prospect comme contacté, le convertir en élève ou archiver sa demande.', 'شوف مطالب التسجيل، سجّل الاتصال، حوّل المترشّح لتلميذ ولا أرشف المطلب.'],
  analytics: ['Consultez les inscriptions, les leçons, les résultats d’examens et les indicateurs financiers autorisés pour une période.', 'شوف الإحصائيات حسب الفترة: التسجيل والحصص والنتائج والأرقام المالية المتاحة.'],
  settings: ['Les paramètres regroupent votre profil, le mot de passe, l’apparence et la langue. Les administrateurs gèrent aussi les informations, les tarifs et les notifications de l’école.', 'في الإعدادات تلقى الملف وكلمة السر والمظهر واللغة. الإدارة تنجّم تغيّر معطيات المدرسة والتعريفات والتنبيهات.'],
  documents: ['Les administrateurs peuvent ajouter, télécharger et supprimer les documents depuis la fiche de l’élève.', 'الإدارة تنجّم تزيد وتحمّل وتفسخ الوثائق من ملف التلميذ.'],
};

const value = (row: Row, key: string) => {
  const field = row[key];
  return typeof field === 'number' || typeof field === 'string' ? String(field) : '';
};

function textFor(language: Language) {
  return (fr: string, tn: string) => language === 'tn' ? tn : fr;
}

function name(row: Row, prefix = '') {
  return [value(row, prefix + 'first_name'), value(row, prefix + 'last_name')].filter(Boolean).join(' ');
}

function statusLabel(status: string, language: Language) {
  const labels: Record<string, [string, string]> = {
    active: ['Actif', 'ناشط'], inactive: ['Inactif', 'موش ناشط'], graduated: ['Diplômé', 'متخرّج'], suspended: ['Suspendu', 'موش ناشط'],
    available: ['Disponible', 'فارغة'], in_use: ['En utilisation', 'قيد الاستعمال'], maintenance: ['En maintenance', 'في الصيانة'],
    out_of_service: ['Hors service', 'خارج الخدمة'], pending: ['En attente', 'في الانتظار'],
    scheduled: ['Programmé', 'مبرمج'], completed: ['Terminé', 'كمل'], cancelled: ['Annulé', 'ملغى'],
    refunded: ['Remboursé', 'مرجّع'], pass: ['Réussi', 'ناجح'], fail: ['Échoué', 'راسب'],
    archived: ['Archivé', 'مؤرشف'], contacted: ['Contacté', 'تكلّمنا معاه'],
    converted: ['Converti', 'تسجّل'], new: ['Nouveau', 'جديد'],
  };
  const label = labels[status];
  return label ? textFor(language)(...label) : status;
}

function titleFor(row: Row, area: RecordArea, language: Language) {
  if (area === 'students' || area === 'instructors' || area === 'leads') return name(row);
  if (area === 'vehicles') return [value(row, 'brand'), value(row, 'model'), value(row, 'license_plate')].filter(Boolean).join(' · ');
  const student = name(row, 'student_') || (row.student && typeof row.student === 'object' ? name(row.student as Row) : '');
  if (area === 'lessons') return [student, value(row, 'scheduled_date'), value(row, 'start_time').slice(0, 5)].filter(Boolean).join(' · ');
  if (area === 'exams') return [student, value(row, 'exam_date'), value(row, 'exam_time').slice(0, 5)].filter(Boolean).join(' · ');
  return [
    student || value(row, 'description') || (language === 'tn' ? expenseCategories[value(row, 'category')]?.tn : value(row, 'category')),
    formatTnd(Number(row.amount), language), value(row, area === 'expenses' ? 'expense_date' : 'payment_date'),
  ].filter(Boolean).join(' · ');
}

async function studentIds(target: string): Promise<string[]> {
  const result = await supabase.rpc('search_students', { p_query: target, p_status: 'all' }).select('id').limit(30);
  if (result.error) throw result.error;
  return (result.data ?? []).map(student => student.id);
}

async function records(area: RecordArea, request: AssistantAppRequest) {
  const { target, from, to, status, upcoming, intent } = request;
  const byId = uuid.test(target);
  const countOnly = intent === 'count';
  const dated = area === 'lessons' ? 'scheduled_date' : area === 'exams' ? 'exam_date' :
    area === 'payments' ? 'payment_date' : area === 'expenses' ? 'expense_date' : area === 'students' ? 'registration_date' : 'created_at';
  const dbTarget = byId ? '' : target;
  const count = { count: 'exact' as const, head: countOnly };
  let query = (area === 'students'
    ? supabase.rpc('search_students', { p_query: dbTarget, p_status: status ?? 'all' }, count)
    : area === 'leads' ? supabase.rpc('search_leads', { p_query: dbTarget }, count)
    : area === 'payments' ? supabase.rpc('search_payments', { p_query: dbTarget }, count)
    : area === 'lessons' ? supabase.from('lessons').select('*, student:students(first_name,last_name)', count)
    : area === 'exams' ? supabase.from('exams').select('*, student:students(first_name,last_name)', count)
    : supabase.from(area).select('*', count)) as unknown as RecordQuery;
  if (byId) query = query.eq('id', target);
  if (status && area !== 'students' && area !== 'expenses') {
    query = query.eq(area === 'exams' ? 'result' : 'status',
      area === 'leads' && status === 'inactive' ? 'archived' : status);
  }
  if (from) {
    query = query.gte(dated, from);
    query = dated === 'created_at'
      ? query.lt(dated, format(addDays(parseISO(to ?? from), 1), 'yyyy-MM-dd'))
      : query.lte(dated, to ?? from);
  }
  else if (upcoming && (area === 'exams' || area === 'lessons')) {
    query = query.gte(dated, schoolDate()).eq(area === 'exams' ? 'result' : 'status',
      area === 'exams' ? 'pending' : 'scheduled');
  }
  if (request.studentId && (area === 'lessons' || area === 'exams' || area === 'payments')) {
    query = query.eq('student_id', request.studentId);
  } else if (dbTarget && (area === 'lessons' || area === 'exams')) {
    const ids = await studentIds(dbTarget);
    if (!ids.length) return { rows: [], total: 0 };
    query = query.in('student_id', ids);
  }

  if (dbTarget && (area === 'instructors' || area === 'vehicles' || area === 'expenses')) {
    const columns = area === 'instructors' ? ['first_name', 'last_name', 'specialization', 'email', 'phone']
      : area === 'vehicles' ? ['brand', 'model', 'license_plate'] : ['category', 'description'];
    const tokens = dbTarget.match(/[\p{L}\p{N}@.-]+/gu)?.slice(0, 8) ?? [];
    if (!tokens.length) return { rows: [], total: 0 };
    for (const token of tokens) query = query.or(columns.map(column => column + '.ilike.*' + token + '*').join(','));
  }
  const { data, error, count: exactCount } = await query
    .order(dated, { ascending: Boolean(upcoming) }).order('id').limit(maxResults);
  if (error) throw error;
  return {
    rows: (data ?? []).filter(row => typeof row.id === 'string'),
    total: exactCount ?? data?.length ?? 0,
  };
}

const recordLabel = {
  remove: ['Supprimer', 'فسّخ'], archive: ['Archiver', 'أرشف'],
  contact: ['Marquer comme contacté', 'سجّل الاتصال'], convert: ['Inscrire comme élève', 'سجّل كتلميذ'],
} as const;

function recordActions(row: Row, area: RecordArea, request: AssistantAppRequest, language: Language, admin: boolean): Actions {
  const t = textFor(language);
  const actions: Actions = [];
  if (area === 'students' && (request.intent === 'open' || request.intent === 'list')) {
    actions.push({
      key: row.id + '-profile', label: t('Ouvrir la fiche', 'حلّ الملف'),
      action: { kind: 'open', path: '/students/' + row.id },
    });
  }
  if (area !== 'leads' && (request.intent === 'edit' || request.intent === 'list') && allowsAssistantAction(area, 'edit', admin)) {
    const task: AssistantForm = { kind: 'form', area, id: row.id };
    if (request.intent === 'edit') {
      const { status, score, amount } = request;
      if (area === 'exams' && (status === 'pass' || status === 'fail' || score !== undefined)) {
        Object.assign(task, { record: { result: status, score } });
      }
      if (area === 'lessons' && status === 'completed') Object.assign(task, { record: { status } });
      if (area === 'payments' && (amount !== undefined || status === 'refunded' || status === 'completed')) {
        Object.assign(task, { record: {
          amount,
          status: status === 'refunded' || status === 'completed' ? status : undefined,
          refunded_on: status === 'refunded' ? schoolDate() : undefined,
        } });
      }
      if (area === 'expenses' && amount !== undefined) Object.assign(task, { record: { amount } });
    }
    actions.push({ key: row.id + '-edit', label: t('Modifier', 'بدّل'), action: task });
  }
  if (area === 'leads' && (request.intent === 'list' || request.intent === 'edit')) {
    actions.push({ key: row.id + '-details', label: t('Détails et notes', 'التفاصيل والملاحظات'),
      action: { kind: 'open', path: '/leads?lead=' + row.id } });
  }
  let operation = request.intent;
  if (operation === 'remove' && ['students', 'instructors', 'vehicles'].includes(area)) operation = 'archive';
  if (operation === 'remove' || operation === 'archive' || operation === 'convert' || operation === 'contact') {
    if (allowsAssistantAction(area, operation, admin)) {
      const [fr, tn] = recordLabel[operation];
      const label = area === 'payments' && operation === 'remove' ? t('Annuler le paiement', 'ألغي الخلاص') : t(fr, tn);
      actions.push({ key: row.id + '-' + operation, label, action: { kind: 'record', area, operation, id: row.id, recordLabel: titleFor(row, area, language) } });
    }
  }
  if (area === 'leads' && request.intent === 'list' && value(row, 'status') !== 'converted') {
    actions.push({ key: row.id + '-convert', label: t(...recordLabel.convert),
      action: { kind: 'record', area, operation: 'convert', id: row.id, recordLabel: titleFor(row, area, language) } });
  }
  return actions;
}

function detailsFor(row: Row, language: Language) {
  const t = textFor(language);
  const fields: [string, string, string][] = [
    ['email', 'Email', 'البريد الإلكتروني'], ['phone', 'Téléphone', 'التليفون'],
    ['address', 'Adresse', 'العنوان'], ['license_type', 'Permis', 'الصنف'],
    ['specialization', 'Spécialité', 'الاختصاص'], ['theory_progress', 'Progression code (%)', 'التقدّم في الكود (%)'],
    ['practical_progress', 'Progression conduite (%)', 'التقدّم في السياقة (%)'], ['receipt_number', 'Reçu', 'الوصل'],
    ['due_on', 'Échéance', 'الأجل'], ['paid_on', 'Encaissement', 'تاريخ الخلاص'], ['refunded_on', 'Remboursement', 'تاريخ الاسترجاع'],
    ['mileage', 'Kilométrage', 'الكيلومترات'], ['next_maintenance', 'Prochaine révision', 'الصيانة الجاية'],
    ['insurance_expiry', 'Échéance de l’assurance', 'أجل التأمين'],
    ['technical_inspection_expiry', 'Échéance de la visite technique', 'أجل الفحص الفني'],
    ['score', 'Note', 'العدد'], ['location', 'Lieu', 'البلاصة'], ['end_time', 'Fin', 'وقت اللي توفى'],
    ['lesson_type', 'Type de leçon', 'نوع الحصّة'], ['exam_type', 'Type d’examen', 'صنف الامتحان'],
    ['payment_type', 'Mode de paiement', 'طريقة الخلاص'], ['license_number', 'Numéro de permis', 'عدد الرخصة'],
    ['hire_date', 'Embauche', 'تاريخ الخدمة'], ['registration_date', 'Inscription', 'تاريخ الترسيم'],
    ['vehicle_type', 'Type de véhicule', 'نوع الكرهبة'], ['transmission', 'Boîte de vitesses', 'الفيتاس'],
    ['fuel_type', 'Carburant', 'الإيسونس'], ['fuel_level', 'Carburant (%)', 'الوقود (%)'],
    ['last_maintenance', 'Dernière révision', 'آخر صيانة'], ['notes', 'Notes', 'ملاحظات'],
  ];
  return fields.flatMap(([key, fr, tn]) => value(row, key) ? [t(fr, tn) + ' · ' + value(row, key)] : []);
}

async function formFor(area: Exclude<RecordArea, 'leads'>, request: AssistantAppRequest): Promise<AssistantForm> {
  const { target, from, amount, time } = request;
  if (area === 'students' || area === 'instructors') {
    const parts = target.trim().split(/\s+/);
    const first_name = parts.length > 1 ? parts.shift() : parts[0];
    const last_name = parts.length > 1 || parts[0] !== first_name ? parts.join(' ') : undefined;
    return { kind: 'form', area, record: first_name ? { first_name, last_name } : undefined };
  }
  if (area === 'vehicles') return { kind: 'form', area };
  if (area === 'expenses') return { kind: 'form', area, record: amount !== undefined || from ? { amount, expense_date: from } : undefined };
  const ids = request.studentId ? [request.studentId] : target ? await studentIds(target) : [];
  const student_id = ids.length === 1 ? ids[0] : undefined;
  if (area === 'payments') return { kind: 'form', area, record: student_id || amount !== undefined ? { student_id, amount } : undefined };
  if (area === 'lessons') return { kind: 'form', area, record: student_id || from || time ? { student_id, scheduled_date: from, start_time: time } : undefined };
  return { kind: 'form', area, record: student_id || from || time ? { student_id, exam_date: from, exam_time: time } : undefined };
}

export async function answerAssistantApp(request: AssistantAppRequest, language: Language, admin: boolean): Promise<AssistantAppReply> {
  const t = textFor(language);
  const { area, intent, target, from, to } = request;
  if (!area) return {
    reply: t('Je peux chercher des dossiers, compter des enregistrements, ouvrir les formulaires et préparer des actions. Essayez « Cherche l’élève Marie Dupont », « Paiements en attente » ou « Programme une leçon ».', 'ننجّم نلوّج على الملفات، نحسب، نحلّ الاستمارات ونحضّر العمليات. جرّب « التلامذة » ولا « برمج حصة ».'),
  };
  if (!admin && (area === 'expenses' || area === 'documents')) return {
    reply: t('Cette rubrique est réservée aux administrateurs.', 'القسم هذا للإدارة فقط.'),
  };
  const section = assistantAreas[area];
  const label = t(section.label, section.tn);
  const open: Actions[number] = {
    key: area, label: t('Ouvrir', 'حلّ') + ' · ' + label, action: { kind: 'open', path: section.path },
  };
  if (intent === 'help') return { reply: t(help[area][0], help[area][1]), actions: [open] };
  if ([from, to].some(date => date && (!datePattern.test(date) || !isValid(parseISO(date)))) || (from && to && to < from)) {
    return { reply: t('Indiquez une période valide au format AAAA-MM-JJ.', 'اكتب تاريخ صحيح بصيغة سنة-شهر-نهار.') };
  }
  if (area === 'settings') {
    const publicTab = request.tab === 'profile' || request.tab === 'preferences';
    const tab = request.tab && (admin || publicTab) ? '?tab=' + request.tab : '';
    if (request.dark !== undefined) return {
      reply: request.dark ? t('Passer en mode sombre ?', 'نبدّل للمظهر الغامق؟') : t('Passer en mode clair ?', 'نبدّل للمظهر الفاتح؟'),
      actions: [{ key: 'theme', label: t('Appliquer', 'طبّق'), action: { kind: 'theme', dark: request.dark } }],
    };
    const action: Actions[number] = { ...open, action: { kind: 'open', path: '/settings' + tab } };
    if (intent === 'list' && !publicTab) {
      if (admin) {
        const { data, error } = await supabase.from('school_settings')
          .select('school_name, address, phone, email, lesson_duration_minutes, max_lessons_per_day, license_types, pricing, notification_preferences')
          .order('id').limit(1).maybeSingle();
        if (error) throw error;
        if (data) {
          const options = request.tab === 'pricing' ? data.pricing : request.tab === 'notifications' ? data.notification_preferences : null;
          const set = options && typeof options === 'object' && !Array.isArray(options)
            ? Object.entries(options).filter(([, item]) => typeof item === 'number' || typeof item === 'boolean')
              .map(([key, item]) => key.replace(/([A-Z])/g, ' $1') + ' · ' + String(item))
            : [];
          const lines = [data.school_name, data.address, data.phone, data.email,
            t('Permis', 'الأصناف') + ' · ' + data.license_types.join(', '),
            t('Durée d’une leçon', 'مدّة الحصّة') + ' · ' + data.lesson_duration_minutes + t(' min', ' دقيقة'),
            t('Leçons maximum par jour', 'أقصى عدد حصص في النهار') + ' · ' + data.max_lessons_per_day];
          return { reply: (set.length ? set : lines).filter(Boolean).join('\n'), actions: [action] };
        }
      } else {
        const { data, error } = await supabase.rpc('school_contact').maybeSingle();
        if (error) throw error;
        if (data) return { reply: [data.school_name, data.address, data.phone, data.email].filter(Boolean).join('\n'), actions: [action] };
      }
    }
    return { reply: t('Ouvrez les paramètres pour consulter ou modifier cette option.', 'حلّ الإعدادات باش تشوف ولا تبدّل الاختيار.'), actions: [action] };
  }
  if (area === 'dashboard' || area === 'analytics') {
    if (intent === 'open') return { reply: label, actions: [open] };
    if (area === 'dashboard') {
      const { data, error } = await supabase.rpc('dashboard_summary').single();
      if (error) throw error;
      return { reply: [
        label, t('Élèves actifs', 'التلامذة الناشطين') + ' · ' + data.active_students,
        t('Moniteurs actifs', 'المعلّمين الناشطين') + ' · ' + data.active_instructors,
        t('Véhicules disponibles', 'الكراهب الفارغة') + ' · ' + data.available_vehicles,
        t('Leçons ce mois-ci', 'حصص الشهر هذا') + ' · ' + data.lessons_this_month,
        ...(admin ? [t('Revenus', 'المداخيل') + ' · ' + formatTnd(data.revenue, language)] : []),
      ].join('\n'), actions: [open] };
    }
    const today = schoolDate();
    const first = from ?? format(subDays(parseISO(today), 29), 'yyyy-MM-dd');
    const last = to ?? (from || today);
    const { data, error } = await supabase.rpc('analytics_report', { p_from: first, p_to: last }).single();
    if (error) throw error;
    return { reply: [
      first + ' → ' + last,
      t('Nouvelles inscriptions', 'تسجيلات جديدة') + ' · ' + data.new_students,
      t('Leçons terminées', 'حصص كملت') + ' · ' + data.completed_lessons,
      t('Examens réussis / échoués', 'امتحانات نجحوا / ما نجحوش') + ' · ' + data.exam_passes + ' / ' + data.exam_failures,
      ...(admin ? [
        t('Revenu net', 'المداخيل الصافية') + ' · ' + formatTnd(data.net_revenue, language),
        t('Paiements en attente', 'خلاص في الانتظار') + ' · ' + formatTnd(data.pending_revenue, language),
        t('Dépenses', 'المصاريف') + ' · ' + formatTnd(data.expenses, language),
      ] : []),
    ].join('\n'), actions: [open] };
  }

  if (area === 'documents') {
    if (!target && !request.studentId) return { reply: t('Indiquez le nom de l’élève dont vous cherchez les documents.', 'اكتب اسم التلميذ اللي تلوّج على وثائقو.'), actions: [open] };
    const students = await records('students', { ...request, intent: 'list', target: request.studentId ?? target });
    const actions: Actions = students.rows.map(student => ({
      key: student.id, label: name(student), action: { kind: 'open', path: '/students/' + student.id + '?tab=documents' },
    }));
    if (students.total === 1 && students.rows[0]) {
      const { data, error } = await supabase.storage.from('student-documents').list(students.rows[0].id, { limit: 8 });
      if (error) throw error;
      const files = data.map(file => file.name.replace(/^[0-9a-f-]{36}_/i, ''));
      return { reply: files.length ? files.join('\n') : t('Aucun document dans cette fiche.', 'ما فما حتى وثيقة في الملف.'), actions };
    }
    return { reply: actions.length ? t('Choisissez une fiche.', 'اختار ملف.') : t('Aucun élève trouvé.', 'ما لقيناش تلميذ.'), actions };
  }

  if (!isRecordArea(area)) return { reply: label, actions: [open] };
  if (intent === 'open' && (!target || area !== 'students')) return { reply: label, actions: [open] };
  if (intent === 'create') {
    if (area === 'leads') return {
      reply: t('Une nouvelle demande passe par le formulaire d’inscription.', 'المطلب الجديد يتبعث من استمارة التسجيل.'),
      actions: [{ key: 'enrollment', label: t('Ouvrir le formulaire', 'حلّ الاستمارة'), action: { kind: 'open', path: '/welcome#inscription' } }],
    };
    if (!allowsAssistantAction(area, 'create', admin)) return { reply: t('Votre compte ne peut pas créer cet enregistrement.', 'الحساب هذا ما ينجّمش يزيد السجل.'), actions: [open] };
    return {
      reply: t('Ouvrez le formulaire pour vérifier les informations et enregistrer.', 'حلّ الاستمارة، ثبّت المعطيات وسجّل.'),
      actions: [{ key: area + '-create', label: t('Ouvrir le formulaire', 'حلّ الاستمارة'), action: await formFor(area, request) }],
    };
  }
  if (intent !== 'count' && intent !== 'list' && intent !== 'open' && !allowsAssistantAction(area, intent, admin)) {
    return { reply: t('Cette action est indisponible avec votre compte ou dans cette rubrique.', 'العملية هاذي موش متاحة للحساب ولا للقسم.'), actions: [open] };
  }
  if (area === 'payments' && intent === 'count' && request.status === 'pending' && !target && !from && admin) {
    const [results, pending] = await Promise.all([records(area, request), supabase.rpc('payment_pending_summary').single()]);
    if (pending.error) throw pending.error;
    return { reply: [
      label + ' · ' + results.total, t('Montant en attente', 'المبلغ في الانتظار') + ' · ' + formatTnd(pending.data.pending_amount, language),
      t('En retard', 'متأخّر') + ' · ' + pending.data.overdue_count,
    ].join('\n'), actions: [open] };
  }
  const { rows, total } = await records(area, intent === 'edit' ? { ...request, status: undefined } : request);
  if (intent === 'count') return { reply: label + ' · ' + total, actions: [open] };
  if (!rows.length) return { reply: t('Aucun résultat. Essayez un autre nom ou une autre date.', 'ما فما نتيجة. جرّب اسم ولا تاريخ آخر.'), actions: [open] };

  const summaries = rows.map((row, index) => {
    const status = statusLabel(value(row, area === 'exams' ? 'result' : 'status'), language);
    const title = [titleFor(row, area, language), status].filter(Boolean).join(' · ');
    const lines = request.detail && total === 1 ? detailsFor(row, language) : [];
    return [total > 1 ? (index + 1) + '. ' + title : title, ...lines].join('\n');
  });
  const actions = [...rows.flatMap((row, index) => recordActions(row, area, request, language, admin)
    .map(item => total > 1 ? { ...item, label: (index + 1) + ' · ' + item.label } : item)), open];
  const remaining = total > rows.length ? '\n' + t('Résultats affichés', 'النتايج اللي تشوف فيهم') + ' · ' + rows.length + '/' + total : '';
  return { reply: summaries.join('\n') + remaining, actions,
    studentId: area === 'students' && total === 1 ? rows[0].id : request.studentId };
}
