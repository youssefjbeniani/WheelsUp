import type { Language } from './i18n';

const tunisianMessages: Record<string, string> = {
  'Élève requis': 'اختار تلميذ.',
  'Date requise': 'اختار تاريخ.',
  'Catégorie requise': 'اختار صنف المصروف.',
  'Prénom requis': 'اكتب الاسم.',
  'Nom requis': 'اكتب اللقب.',
  'Email invalide': 'تثبّت من الإيميل.',
  'Marque requise': 'اكتب ماركة الكرهبة.',
  'Modèle requis': 'اكتب الموديل.',
  'Immatriculation requise': 'اكتب ترقيم الكرهبة.',
  'Heure de début requise': 'حطّ وقت البداية.',
  'Heure de fin requise': 'حطّ وقت النهاية.',
  'La fin doit suivre le début.': 'وقت النهاية يلزم يجي بعد وقت البداية.',
  'Moniteur requis pour ce cours.': 'اختار معلّم للحصّة هاذي.',
  'Véhicule requis pour ce cours.': 'اختار كرهبة للحصّة هاذي.',
  'Numéro de téléphone invalide': 'تثبّت من نومرو التيليفون.',
  'Entrez entre 8 et 15 chiffres': 'اكتب بين 8 و15 رقم.',
  'Saisissez un montant avec au plus 3 décimales': 'اكتب مبلغ فيه 3 أرقام على الأكثر بعد الفاصلة.',
  'Le montant doit être supérieur à zéro': 'المبلغ يلزم يكون أكبر من صفر.',
  'La date de naissance doit être passée': 'تاريخ الولادة يلزم يكون قبل اليوم.',
  'La date de naissance doit être passée.': 'تاريخ الولادة يلزم يكون قبل اليوم.',
  'Entrez une note de 0 à 100': 'حطّ عدد بين 0 و100.',
  'Entrez un numéro de tentative positif': 'عدد المحاولات يلزم يبدأ من 1.',
  'Une note exige un résultat réussi ou échoué.': 'باش تسجّل العدد، حدّد التلميذ نجح وإلّا لا.',
  'Le résultat ne peut pas précéder l’examen.': 'ما تنجّمش تسجّل النتيجة قبل الامتحان.',
  'Date d’échéance requise.': 'حدّد آخر نهار للخلاص.',
  'Date d’encaissement requise.': 'حدّد نهار اللي وصل فيه الخلاص.',
  'Le remboursement doit suivre l’encaissement.': 'نهار الترجيع ما يجيش قبل نهار الخلاص.',
  'Le remboursement doit suivre un encaissement.': 'يلزم الخلاص يوصل قبل ما ترجّع الفلوس.',
  'Un encaissement doit être remboursé pour être annulé.': 'باش تلغي خلاص وصل، يلزم ترجّع الفلوس.',
  'Une date d’encaissement exige un paiement encaissé.': 'تاريخ الخلاص يتسجّل كان الخلاص وصل.',
  'Saisissez un niveau de carburant': 'حطّ قداش بقى إيسونس في الكرهبة.',
  'Le niveau doit être entre 0 et 100': 'النسبة يلزم تكون بين 0 و100.',
  'Sélectionnez un élève actif.': 'اختار تلميذ ناشط.',
  'Sélectionnez un moniteur actif.': 'اختار معلّم ناشط.',
  'Sélectionnez un véhicule disponible.': 'اختار كرهبة فارغة.',
  'Le résultat peut être saisi après le début de l’examen.': 'تنجم تسجّل النتيجة بعد ما يبدأ الامتحان.',
  'La limite quotidienne de leçons est atteinte.': 'وصلت لأقصى عدد حصص في النهار.',
  'Ce moniteur a atteint sa limite quotidienne de leçons.': 'المعلّم هذا وصل لأقصى عدد حصص في النهار.',
  'Réaffectez ou annulez les leçons à venir avant de modifier ce statut.': 'بدّل أو ألغي الحصص الجاية قبل ما تبدّل الحالة.',
  'Vérifiez le nom, le téléphone et l’adresse email.': 'تثبّت من الاسم والتيليفون والإيميل.',
  'Cette catégorie de permis n’est pas proposée.': 'الصنف هذا موش موجود في المدرسة.',
  'Le moniteur ne couvre pas la catégorie de permis de cet élève.': 'المعلّم هذا ما يقرّيش صنف البرمي متاع التلميذ.',
  'Le véhicule ne correspond pas à la catégorie de permis de cet élève.': 'الكرهبة هاذي ما تصلحش لصنف البرمي متاع التلميذ.',
  'Renseignez une assurance valable à la date du cours.': 'حطّ تأمين مازال صالح نهار الحصّة.',
  'Renseignez une visite technique valable à la date du cours.': 'حطّ فحص فنّي مازال صالح نهار الحصّة.',
  'Réaffectez les cours à venir avant de modifier les documents ou la catégorie du véhicule.': 'بدّل الكرهبة للحصص الجاية قبل ما تبدّل وثائقها ولا صنفها.',
  'Réaffectez les cours à venir avant de changer le permis de l’élève.': 'بدّل برمجة الحصص الجاية قبل ما تبدّل صنف البرمي متاع التلميذ.',
  'Réaffectez les cours à venir avant de changer la spécialisation du moniteur.': 'بدّل برمجة الحصص الجاية قبل ما تبدّل اختصاص المعلّم.',
  'Action non autorisée.': 'حسابك ما عندوش الصلاحيّة للعملية هاذي.',
  'Action indisponible.': 'العملية هاذي موش متاحة توّا.',
};

export function fieldErrorMessage(message: string | undefined, language: Language) {
  if (!message || language === 'fr') return message;
  const limit = message.match(/(?:at most|less than or equal to) (\d+) character/i);
  return tunisianMessages[message] ?? (limit ? `ما تفوتش ${limit[1]} حرف.` : 'تثبّت من المعلومة هاذي.');
}

export function errorMessage(error: unknown, language: Language = 'fr') {
  if (error instanceof UserFacingError) return error.message;
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message : undefined;
  if (message && Object.prototype.hasOwnProperty.call(tunisianMessages, message)) {
    return language === 'fr' ? message : tunisianMessages[message];
  }
  if (errorCode(error) === '42501') return language === 'fr' ? 'Action non autorisée.' : tunisianMessages['Action non autorisée.'];
  if (errorCode(error) === '23505') return language === 'fr' ? 'Cette information est déjà enregistrée.' : 'المعلومة هاذي مسجّلة من قبل.';
  return language === 'fr' ? 'Une erreur s’est produite. Réessayez.' : 'صار مشكل. عاود جرّب.';
}

export class UserFacingError extends Error {}

export function errorCode(error: unknown) {
  return error && typeof error === 'object' && 'code' in error ? error.code : undefined;
}
