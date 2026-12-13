import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowDown, ArrowUpRight, BookOpen, CarFront, CheckCircle2, ChevronDown, ClipboardCheck, Mail, MapPin, Moon, Phone, Sun } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTheme } from '@/contexts/ThemeContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { errorCode } from '@/lib/errors';
import { phoneNumber } from '@/lib/school';
import './welcome.css';

const lessonPhoto = '/welcome/driving-lesson.webp';

const training = [
  {
    icon: BookOpen,
    title: 'Le code de la route',
    titleTn: 'الكود',
    description: 'Apprenez à lire la signalisation et à appliquer les règles de circulation.',
    descriptionTn: 'تعلّم تقرا البانوات وتطبّق قواعد الطريق.',
  },
  {
    icon: CarFront,
    title: 'Les leçons de conduite',
    titleTn: 'حصص السياقة',
    description: 'Pratiquez au volant d’un véhicule de l’auto-école. Les créneaux sont à convenir avec l’équipe.',
    descriptionTn: 'تتدرّب بكراهب المدرسة. تتّفق معانا على أوقات الحصص.',
  },
  {
    icon: ClipboardCheck,
    title: 'La préparation à l’examen',
    titleTn: 'التحضير للامتحان',
    description: 'Entraînez-vous aux épreuves de code et de conduite avant de passer votre permis.',
    descriptionTn: 'حضّر روحك للكود والسياقة قبل ما تعدّي البرمي.',
  },
];

const contactFields = [
  { name: 'first_name', type: 'text', autoComplete: 'given-name', maxLength: 100, required: true },
  { name: 'last_name', type: 'text', autoComplete: 'family-name', maxLength: 100, required: true },
  { name: 'phone', type: 'tel', autoComplete: 'tel', maxLength: 26, required: true },
  { name: 'email', type: 'email', autoComplete: 'email', maxLength: 254, required: false },
] as const;

type ContactField = (typeof contactFields)[number]['name'];
type FieldErrors = Partial<Record<ContactField, true>>;

export default function Landing() {
  const { isDark, toggleDarkMode } = useTheme();
  const { language, dir, setLanguage, t, text } = useLanguage();
  const { hash } = useLocation();
  useEffect(() => {
    if (hash !== '#inscription') return;
    const title = document.getElementById('inscription');
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'start' });
  }, [hash]);
  const { data: contact } = useQuery({
    queryKey: ['school-contact'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('school_contact').maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const schoolName = contact?.school_name || text('Auto École', 'مدرسة السياقة');
  const labels = { first_name: t.students.firstName, last_name: t.students.lastName, phone: t.students.phone, email: t.students.email };
  const schoolPhone = phoneNumber.safeParse(contact?.phone);
  const [formData, setFormData] = useState({
    first_name: '',
    last_name: '',
    phone: '',
    email: '',
    license_type: 'B',
    message: '',
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<'rate' | 'failed' | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const errorSummary = useRef<HTMLDivElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);

  const permitTypes = contact?.license_types ?? ['A', 'B', 'C', 'D'];
  const selectedPermit = permitTypes.includes(formData.license_type) ? formData.license_type : permitTypes[0];
  const invalidFields = contactFields.filter(({ name }) => fieldErrors[name]);

  useEffect(() => {
    const title = `${text('Permis de conduire', 'برمي السياقة')} | ${schoolName}`;
    const description = text(`Cours de code, leçons de conduite et demande d’inscription à ${schoolName}.`, `الكود وحصص السياقة ومطلب الترسيم في ${schoolName}.`);
    const previousTitle = document.title;
    document.title = title;

    const restore = [
      ['name', 'description', description],
      ['property', 'og:title', title],
      ['property', 'og:description', description],
      ['property', 'og:image', new URL(lessonPhoto, window.location.origin).href],
    ].map(([attribute, name, content]) => {
      const existing = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`);
      const meta = existing ?? document.createElement('meta');
      const previous = meta.content;
      meta.setAttribute(attribute, name);
      meta.content = content;
      if (!existing) document.head.append(meta);
      return () => { if (existing) meta.content = previous; else meta.remove(); };
    });
    return () => {
      document.title = previousTitle;
      restore.forEach(reset => reset());
    };
  }, [schoolName, text]);

  useEffect(() => {
    if (submitted) confirmation.current?.focus();
  }, [submitted]);

  function updateContactField(name: ContactField, value: string) {
    setFormData(previous => ({ ...previous, [name]: value }));
    setFieldErrors(previous => previous[name] ? { ...previous, [name]: undefined } : previous);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const phone = phoneNumber.safeParse(formData.phone);
    const emailInput = event.currentTarget.elements.namedItem('email');
    const errors: FieldErrors = {};
    if (!formData.first_name.trim()) errors.first_name = true;
    if (!formData.last_name.trim()) errors.last_name = true;
    if (!phone.success) errors.phone = true;
    if (emailInput instanceof HTMLInputElement && emailInput.validity.typeMismatch) {
      errors.email = true;
    }
    setFieldErrors(errors);
    setFormError(null);

    if (Object.keys(errors).length || !phone.success) {
      requestAnimationFrame(() => errorSummary.current?.focus());
      return;
    }

    setIsSubmitting(true);
    try {
      const { error } = await supabase.rpc('submit_enrollment', {
        p_first_name: formData.first_name.trim(),
        p_last_name: formData.last_name.trim(),
        p_phone: phone.data,
        p_email: formData.email.trim(),
        p_license_type: selectedPermit,
        p_message: formData.message.trim(),
      });
      if (error) throw error;
      setSubmitted(true);
    } catch (error: unknown) {
      setFormError(errorCode(error) === 'P0001' ? 'rate' : 'failed');
    } finally {
      setIsSubmitting(false);
    }
  }

  const enrollmentErrors = {
    first_name: text('Saisissez votre prénom.', 'اكتب اسمك.'),
    last_name: text('Saisissez votre nom.', 'اكتب لقبك.'),
    phone: text('Saisissez un numéro de 8 à 15 chiffres.', 'اكتب نومرو فيه بين 8 و15 رقم.'),
    email: text('Saisissez une adresse email valide.', 'تثبّت من الإيميل متاعك.'),
  };

  return (
    <div lang={language === 'tn' ? 'ar-TN' : 'fr'} dir={dir} className="welcome-page">
      <a href="#welcome-content" className="welcome-skip">{text('Aller au contenu', 'امشي للمحتوى')}</a>
      <header className="welcome-header">
        <div className="welcome-wrap welcome-header-inner">
          <a href="#welcome-content" className="welcome-brand" dir="ltr">
            <span aria-hidden="true" className="welcome-mark" />
            <span>WheelsUp</span>
          </a>
          <nav aria-label={text('Navigation principale', 'أقسام الموقع')} className="welcome-nav">
            <a href="#formation">{text('La formation', 'شنوّة باش تتعلّم')}</a>
            <a href="#inscription">{text('Inscription', 'الترسيم')}</a>
          </nav>
          <div className="welcome-header-actions">
            <button type="button" className="welcome-theme-toggle welcome-language-toggle"
              aria-label={text('Passer au tunisien', 'بدّل للفرنسية')}
              onClick={() => setLanguage(language === 'tn' ? 'fr' : 'tn')}>
              {text('تونسي', 'FR')}
            </button>
            <button
              type="button"
              className="welcome-theme-toggle"
              onClick={toggleDarkMode}
              aria-label={t.settings.darkMode}
              aria-pressed={isDark}
              title={isDark ? text('Activer le mode clair', 'بدّل للمظهر الفاتح') : text('Activer le mode sombre', 'بدّل للمظهر الغامق')}
            >
              {isDark ? <Sun aria-hidden="true" size={18} /> : <Moon aria-hidden="true" size={18} />}
            </button>
            <Link to="/auth" className="welcome-admin">
              {text('Espace admin', 'فضاء الإدارة')} <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </div>
      </header>

      <main id="welcome-content" tabIndex={-1}>
        <section className="welcome-hero" aria-labelledby="welcome-title">
          <img
            src={lessonPhoto}
            className="welcome-hero-photo"
            alt={text('Une élève au volant face à un parcours de conduite balisé par des cônes', 'تلميذة تسوق في مسلك تدريب فيه أقماع')}
            width={1536}
            height={1024}
            fetchPriority="high"
          />
          <div className="welcome-wrap welcome-hero-inner">
            <div className="welcome-hero-copy">
              <h1 id="welcome-title">{text('Apprendre', 'تعلّم')} <em>{text('à conduire.', 'تسوق.')}</em></h1>
              <p>{text('Cours de code et leçons de conduite pour préparer votre permis.', 'كود وحصص سياقة باش تحضّر للبرمي متاعك.')}</p>
              <div className="welcome-hero-actions">
                <a className="welcome-button" href="#inscription">
                  {text('Demander une inscription', 'ابعث مطلب ترسيم')} <ArrowUpRight aria-hidden="true" size={18} />
                </a>
                <a className="welcome-text-action" href="#formation">
                  {text('Voir la formation', 'شوف شنوّة باش تتعلّم')} <ArrowDown aria-hidden="true" size={16} />
                </a>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="formation" className="welcome-training">
          <div className="welcome-wrap welcome-training-grid">
            <div className="welcome-training-intro">
              <h2 id="formation" tabIndex={-1}>{text('Votre formation', 'شنوّة باش تتعلّم')}</h2>
              <img
                className="welcome-training-photo"
                src="/sign-in/driving-course-mobile.jpg"
                alt={text('Des cônes de signalisation à côté d’une voiture sur un parcours d’entraînement', 'أقماع حدّ كرهبة في مسلك تدريب')}
                width={736}
                height={1104}
                loading="lazy"
                decoding="async"
              />
            </div>
            <ul className="welcome-training-list">
              {training.map(({ icon: Icon, title, titleTn, description, descriptionTn }) => (
                <li key={title}>
                  <Icon aria-hidden="true" size={24} strokeWidth={1.5} />
                  <div>
                    <h3>{text(title, titleTn)}</h3>
                    <p>{text(description, descriptionTn)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="welcome-enrollment" aria-labelledby="inscription">
          <div className="welcome-wrap welcome-enrollment-grid">
            <div className="welcome-enrollment-intro">
              <h2 id="inscription" tabIndex={-1}>{text('Demande d’inscription', 'مطلب ترسيم')}</h2>
              <p>{text('Choisissez le permis que vous souhaitez préparer. L’auto-école vous recontactera pour organiser la suite.', 'اختار صنف البرمي اللي تحب تحضّرلو. المدرسة تو تتّصل بيك باش تتّفقوا على الباقي.')}</p>
            </div>

            <div className="welcome-form-card">
              {submitted ? (
                <div ref={confirmation} tabIndex={-1} className="welcome-confirmation">
                  <CheckCircle2 aria-hidden="true" size={32} strokeWidth={1.5} />
                  <h3>{text('Demande envoyée', 'مطلبك تبعث')}</h3>
                  <p>{text('L’auto-école vous recontactera aux coordonnées indiquées.', 'المدرسة تو تتّصل بيك بالمعلومات اللي خلّيتها.')}</p>
                </div>
              ) : (
                <form noValidate onSubmit={handleSubmit} aria-labelledby="inscription" aria-busy={isSubmitting} className="welcome-form">
                  {invalidFields.length > 0 && (
                    <div ref={errorSummary} className="welcome-error-summary" tabIndex={-1} aria-labelledby="enrollment-errors">
                      <h3 id="enrollment-errors">{text('Vérifiez vos coordonnées', 'تثبّت من معلوماتك')}</h3>
                      <ul>
                        {invalidFields.map(({ name }) => (
                          <li key={name}><a href={`#enrollment-${name}`}>{labels[name]}</a></li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="welcome-fields">
                    {contactFields.map(({ name, type, autoComplete, maxLength, required }) => (
                      <div className="welcome-field" key={name}>
                        <Label htmlFor={`enrollment-${name}`}>
                          {labels[name]} {required ? <span aria-hidden="true">*</span> : <span>{text('(facultatif)', '(اختياري)')}</span>}
                        </Label>
                        <Input
                          id={`enrollment-${name}`}
                          name={name}
                          type={type}
                          dir={type === 'text' ? 'auto' : 'ltr'}
                          autoComplete={autoComplete}
                          maxLength={maxLength}
                          className="welcome-control"
                          value={formData[name]}
                          onChange={event => updateContactField(name, event.target.value)}
                          required={required}
                          aria-invalid={fieldErrors[name] ? true : undefined}
                          aria-describedby={fieldErrors[name] ? `enrollment-${name}-error` : undefined}
                        />
                        {fieldErrors[name] && <p id={`enrollment-${name}-error`} className="welcome-field-error">{enrollmentErrors[name]}</p>}
                      </div>
                    ))}
                  </div>

                  <div className="welcome-field">
                    <Label htmlFor="permit-type">{t.students.licenseType}</Label>
                    <div className="welcome-select">
                      <select
                        id="permit-type"
                        name="license_type"
                        className="welcome-control"
                        value={selectedPermit}
                        onChange={event => setFormData(previous => ({ ...previous, license_type: event.target.value }))}
                      >
                        {permitTypes.map(type => <option key={type} value={type}>{text('Permis', 'برمي')} {type}</option>)}
                      </select>
                      <ChevronDown aria-hidden="true" size={17} />
                    </div>
                  </div>

                  <div className="welcome-field">
                    <Label htmlFor="enrollment-message">{text('Message', 'ميساج')} <span>{text('(facultatif)', '(اختياري)')}</span></Label>
                    <Textarea
                      id="enrollment-message"
                      name="message"
                      className="welcome-control"
                      rows={3}
                      maxLength={1000}
                      value={formData.message}
                      onChange={event => setFormData(previous => ({ ...previous, message: event.target.value }))}
                    />
                  </div>

                  <p className="welcome-privacy">{text('Vos coordonnées sont transmises à l’auto-école pour traiter cette demande.', 'معلوماتك تمشي للمدرسة باش تتصرّف في مطلبك.')}</p>
                  {formError && <p className="welcome-field-error" role="alert">{formError === 'rate'
                    ? text('Attendez une minute avant de réessayer.', 'استنّى دقيقة وعاود جرّب.')
                    : text('Votre demande n’a pas pu être envoyée. Veuillez réessayer.', 'المطلب ما تبعثش. عاود جرّب.')}</p>}
                  <Button className="welcome-button" type="submit" disabled={isSubmitting}>
                    {isSubmitting ? text('Envoi en cours…', 'قاعد يتبعث…') : text('Envoyer ma demande', 'ابعث مطلبي')}
                    {!isSubmitting && <ArrowUpRight aria-hidden="true" size={18} />}
                  </Button>
                </form>
              )}
            </div>

            {(schoolPhone.success || contact?.email || contact?.address) && (
              <div className="welcome-contact">
                <h3>{text('Contacter l’auto-école', 'كلّم المدرسة')}</h3>
                <address>
                  {schoolPhone.success && (
                    <a href={`tel:${schoolPhone.data}`}>
                      <Phone aria-hidden="true" size={17} /> <bdi>{contact?.phone}</bdi>
                    </a>
                  )}
                  {contact?.email && (
                    <a href={`mailto:${contact.email}`}>
                      <Mail aria-hidden="true" size={17} /> <bdi>{contact.email}</bdi>
                    </a>
                  )}
                  {contact?.address && (
                    <span><MapPin aria-hidden="true" size={17} /> {contact.address}</span>
                  )}
                </address>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="welcome-footer">
        <div className="welcome-wrap welcome-footer-inner">
          <p>© {new Date().getFullYear()} {schoolName}</p>
          <a href="#welcome-content">{text('Haut de page', 'ارجع للفوق')}</a>
        </div>
      </footer>
    </div>
  );
}
