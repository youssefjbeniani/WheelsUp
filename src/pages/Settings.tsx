import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/hooks/use-toast';
import { useEffect, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { phoneNumber } from '@/lib/school';
import { errorMessage, UserFacingError } from '@/lib/errors';
import { brandingPalette, normalizeBrandColor } from '@/lib/branding-colors';
import { ReminderActivity } from '@/components/ReminderActivity';
import type { Json, TablesUpdate } from '@/integrations/supabase/types';
import { 
  LogOut, 
  User, 
  Shield, 
  Languages, 
  Building2, 
  Bell, 
  Palette,
  GraduationCap,
  CreditCard,
  Save,
  Loader2,
  Moon,
  Sun,
  Upload
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

function BrandColorField({ id, label, pickerLabel, value, fallback, onChange, disabled }: {
  id: string;
  label: string;
  pickerLabel: string;
  value: string;
  fallback: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const { text } = useLanguage();
  const color = normalizeBrandColor(value);

  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="flex gap-2">
      <Input type="color" aria-label={pickerLabel}
        className="h-11 w-14 shrink-0 cursor-pointer p-1" disabled={disabled}
        value={color ?? fallback} onChange={event => onChange(event.target.value)} />
      <Input id={id} dir="ltr" autoComplete="off" spellCheck={false}
        className="h-11 min-w-0 flex-1 font-mono" disabled={disabled}
        value={value} onChange={event => onChange(event.target.value)}
        onBlur={() => { if (color && color !== value) onChange(color); }}
        aria-invalid={!color} aria-describedby={!color ? id + '-error' : undefined} />
    </div>
    {!color && <p id={id + '-error'} className="text-sm text-destructive">
      {text('Entrez une couleur comme #356b51 ou #385.', 'اكتب لون كيف #356b51 ولا #385.')}
    </p>}
  </div>;
}

const Settings = () => {
  const { t, language, setLanguage, dir, text: localize } = useLanguage();
  const { profile, roles, isAdmin, signOut, user, updateProfile } = useAuth();
  const { theme, isDark, toggleDarkMode, updateTheme } = useTheme();
  const [params, setParams] = useSearchParams();
  const requestedTab = params.get('tab') ?? 'profile';
  const allowedTabs = isAdmin
    ? ['profile', 'preferences', 'branding', 'school', 'pricing', 'notifications']
    : ['profile', 'preferences'];
  const activeTab = allowedTabs.includes(requestedTab) ? requestedTab : 'profile';
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [profilePhone, setProfilePhone] = useState(profile?.phone ?? '');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [hydratedSettingsId, setHydratedSettingsId] = useState<string>();
  const { data: savedSettings, isError: settingsError } = useQuery({
    queryKey: ['school-settings'],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from('school_settings').select('*').order('id').limit(1).single();
      if (error) throw error;
      return data;
    },
  });
  
  // School settings state
  const [schoolSettings, setSchoolSettings] = useState({
    schoolName: theme.schoolName || 'Auto École Excellence',
    address: '',
    phone: '',
    email: '',
    licenseTypes: ['A', 'B', 'C', 'D'],
    defaultLessonDuration: 60,
    maxLessonsPerDay: 8,
  });

  // Branding settings
  const [brandingSettings, setBrandingSettings] = useState({
    primaryColor: theme.primaryColor,
    secondaryColor: theme.secondaryColor,
    logoUrl: theme.logoUrl ?? '',
  });

  // Pricing settings
  const [pricingSettings, setPricingSettings] = useState({
    lessonPriceB: 35,
    lessonPriceA: 40,
    packagePrice10h: 300,
    packagePrice20h: 550,
    examFeeTheory: 30,
    examFeePractical: 50,
  });

  // Notification settings
  const [notifications, setNotifications] = useState({
    emailLessonReminder: false,
    emailExamReminder: false,
  });

  const settingsReady = Boolean(savedSettings && savedSettings.id === hydratedSettingsId);
  const primaryColor = normalizeBrandColor(brandingSettings.primaryColor);
  const secondaryColor = normalizeBrandColor(brandingSettings.secondaryColor);
  const previewColors = brandingPalette(primaryColor ?? theme.primaryColor, secondaryColor ?? theme.secondaryColor, isDark);
  const previewStyle = {
    '--primary': previewColors['--brand-primary'],
    '--primary-foreground': previewColors['--brand-primary-foreground'],
    '--secondary': previewColors['--brand-secondary'],
    '--secondary-foreground': previewColors['--brand-secondary-foreground'],
  } as CSSProperties;

  useEffect(() => {
    if (!savedSettings || savedSettings.id === hydratedSettingsId) return;
    setSchoolSettings(previous => ({
      ...previous,
      schoolName: savedSettings.school_name,
      address: savedSettings.address ?? '',
      phone: savedSettings.phone ?? '',
      email: savedSettings.email ?? '',
      licenseTypes: savedSettings.license_types,
      defaultLessonDuration: savedSettings.lesson_duration_minutes,
      maxLessonsPerDay: savedSettings.max_lessons_per_day,
    }));
    setBrandingSettings({
      primaryColor: normalizeBrandColor(savedSettings.primary_color ?? '') ?? '#7c3aed',
      secondaryColor: normalizeBrandColor(savedSettings.secondary_color ?? '') ?? '#4f46e5',
      logoUrl: savedSettings.logo_url ?? '',
    });
    setPricingSettings(previous => ({ ...previous, ...(savedSettings.pricing as Partial<typeof previous>) }));
    const preferences = savedSettings.notification_preferences as Partial<typeof notifications> | null;
    setNotifications({
      emailLessonReminder: preferences?.emailLessonReminder === true,
      emailExamReminder: preferences?.emailExamReminder === true,
    });
    setHydratedSettingsId(savedSettings.id);
  }, [savedSettings, hydratedSettingsId]);

  const save = async (operation: () => Promise<void>, description: string) => {
    setIsLoading(true);
    try {
      await operation();
      toast({ title: t.common.success, description });
    } catch (error) {
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveProfile = () => save(async () => {
    const name = fullName.trim();
    if (!name || name.length > 100) throw new UserFacingError(localize('Entrez un nom de 1 à 100 caractères.', "اكتب اسم بين حرف و100 حرف."));
    await updateProfile({ full_name: name, phone: profilePhone.trim() ? phoneNumber.parse(profilePhone) : null });
  }, language === 'tn' ? 'تبدّلت معلوماتك.' : 'Profil mis à jour');

  const handleSavePassword = () => save(async () => {
    if (password.length < 12) throw new UserFacingError(localize('Utilisez au moins 12 caractères.', "استعمل 12 حرف على الأقلّ."));
    if (password !== passwordConfirmation) throw new UserFacingError(localize('Les deux mots de passe doivent être identiques.', "كلمتي السرّ يلزم يكونوا كيف كيف."));
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    setPassword('');
    setPasswordConfirmation('');
  }, language === 'tn' ? 'تبدّلت كلمة السر' : 'Mot de passe mis à jour');

  const handleSaveBranding = () => save(async () => {
    if (!savedSettings || !primaryColor || !secondaryColor) return;
    const nameChanged = schoolSettings.schoolName !== savedSettings.school_name;
    const schoolName = nameChanged ? schoolSettings.schoolName.trim() : undefined;
    if (schoolName !== undefined && (!schoolName || schoolName.length > 100)) {
      throw new UserFacingError(localize('Entrez un nom d’école de 1 à 100 caractères.', 'اكتب اسم المدرسة بين حرف و100 حرف.'));
    }
    const logoChanged = brandingSettings.logoUrl !== (savedSettings.logo_url ?? '');
    const logoUrl = brandingSettings.logoUrl.trim();
    if (logoChanged && logoUrl && (!URL.canParse(logoUrl) || new URL(logoUrl).protocol !== 'https:')) {
      throw new UserFacingError(localize('Utilisez une URL HTTPS pour le logo.', 'استعمل لينك HTTPS للّوڨو.'));
    }
    await updateTheme({
      primaryColor,
      secondaryColor,
      schoolName,
      logoUrl: logoChanged ? logoUrl || null : undefined,
    }, savedSettings.id);
    void queryClient.invalidateQueries({ queryKey: ['school-settings'] });
    void queryClient.invalidateQueries({ queryKey: ['school-contact'] });
  }, language === 'tn' ? 'تسجّل المظهر الجديد متاع المدرسة.' : 'Branding enregistré');

  const handleSaveSchoolSettings = (section: 'school' | 'pricing' | 'notifications') => save(async () => {
    if (!savedSettings) throw new UserFacingError(localize('Impossible de charger les paramètres.', "الإعدادات ما تحمّلتش."));
    let values: TablesUpdate<'school_settings'>;
    if (section === 'school') {
      const email = schoolSettings.email.trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new UserFacingError(localize('Saisissez une adresse email valide.', "تثبّت من الإيميل."));
      if (!Number.isInteger(schoolSettings.maxLessonsPerDay) || schoolSettings.maxLessonsPerDay < 1 || schoolSettings.maxLessonsPerDay > 100) {
        throw new UserFacingError(localize('Indiquez entre 1 et 100 leçons par jour.', "حطّ بين حصّة و100 حصّة في النهار."));
      }
      if (!schoolSettings.licenseTypes.length) throw new UserFacingError(localize('Sélectionnez au moins une catégorie de permis.', "اختار صنف برمي واحد على الأقلّ."));
      values = {
        license_types: schoolSettings.licenseTypes,
        address: schoolSettings.address.trim() || null,
        phone: schoolSettings.phone.trim() ? phoneNumber.parse(schoolSettings.phone) : null,
        email: email || null,
        lesson_duration_minutes: schoolSettings.defaultLessonDuration,
        max_lessons_per_day: schoolSettings.maxLessonsPerDay,
      };
    } else if (section === 'pricing') {
      if (Object.values(pricingSettings).some(value => !Number.isFinite(value) || value < 0)) throw new UserFacingError(localize('Saisissez des tarifs valides.', "تثبّت من السوام المدخّلة."));
      values = { pricing: pricingSettings };
    } else {
      values = {
        notification_preferences: { ...(savedSettings.notification_preferences as Record<string, Json>), ...notifications },
      };
    }
    const { data, error } = await supabase.from('school_settings').update(values).eq('id', savedSettings.id).select('*').single();
    if (error) throw error;
    queryClient.setQueryData(['school-settings'], data);
    void queryClient.invalidateQueries({ queryKey: ['lesson-default-duration'] });
    void queryClient.invalidateQueries({ queryKey: ['school-permits'] });
    void queryClient.invalidateQueries({ queryKey: ['school-contact'] });
  }, language === 'tn' ? 'تسجّلت الإعدادات.' : 'Paramètres enregistrés');

  return (
    <div className="admin-page" dir={dir}>
      <header className="admin-page-header">
        <div>
          <h1 className="tracking-tight">{t.settings.title}</h1>
          <p className="mt-1 text-muted-foreground">
            {isAdmin
              ? (language === 'tn' ? 'إعدادات المدرسة' : 'Paramètres de l’auto-école')
              : (language === 'tn' ? 'تفضيلاتك الشخصية' : 'Vos préférences personnelles')}
          </p>
        </div>
      </header>


      {settingsError && <p role="alert" className="text-destructive">{localize("Les paramètres de l’école sont indisponibles.", "إعدادات المدرسة ما تحمّلتش.")}</p>}
      {isAdmin && !settingsReady && !settingsError && <p role="status">{t.common.loading}</p>}
      <Tabs value={activeTab} onValueChange={tab => {
        setParams(previous => { const next = new URLSearchParams(previous); next.set('tab', tab); return next; }, { replace: true });
      }} className="space-y-6">
        <TabsList className="admin-section-tabs">
          <TabsTrigger value="profile" className="gap-2">
            <User className="h-4 w-4" />
            {language === 'tn' ? 'الملفّ' : 'Profil'}
          </TabsTrigger>
          <TabsTrigger value="preferences" className="gap-2">
            <Palette className="h-4 w-4" />
            {language === 'tn' ? 'اختياراتك' : 'Préférences'}
          </TabsTrigger>
          {isAdmin && settingsReady && (
            <>
              <TabsTrigger value="branding" className="gap-2">
                <Upload className="h-4 w-4" />
                {language === 'tn' ? 'العلامة' : 'Branding'}
              </TabsTrigger>
              <TabsTrigger value="school" className="gap-2">
                <Building2 className="h-4 w-4" />
                {language === 'tn' ? 'المدرسة' : 'École'}
              </TabsTrigger>
              <TabsTrigger value="pricing" className="gap-2">
                <CreditCard className="h-4 w-4" />
                {language === 'tn' ? 'الأسعار' : 'Tarifs'}
              </TabsTrigger>
              <TabsTrigger value="notifications" className="gap-2">
                <Bell className="h-4 w-4" />
                {language === 'tn' ? 'التنبيهات' : 'Notifications'}
              </TabsTrigger>
            </>
          )}
        </TabsList>

        {/* Profile Tab */}
        <TabsContent value="profile">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  {language === 'tn' ? 'معلوماتك الشخصيّة' : 'Informations personnelles'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="profile-name">{language === 'tn' ? 'الاسم واللقب' : 'Nom complet'}</Label>
                  <Input id="profile-name" autoComplete="name" maxLength={100} value={fullName} onChange={event => setFullName(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="profile-email">{language === 'tn' ? 'الإيميل' : 'Email'}</Label>
                  <Input id="profile-email" type="email" defaultValue={user?.email || ''} disabled />
                  <p className="text-xs text-muted-foreground">
                    {language === 'tn' ? 'الإيميل ما ينجمش يتبدل' : "L'email ne peut pas être modifié"}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="profile-phone">{language === 'tn' ? 'التيليفون' : 'Téléphone'}</Label>
                  <Input id="profile-phone" type="tel" autoComplete="tel" value={profilePhone} onChange={event => setProfilePhone(event.target.value)} placeholder="+216 XX XXX XXX" />
                </div>
                <Button onClick={handleSaveProfile} disabled={isLoading}>
                  {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                  <Save className="me-2 h-4 w-4" />
                  {t.common.save}
                </Button>
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  {language === 'tn' ? 'أمان الحساب والصلاحيّات' : 'Sécurité & Rôles'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label className="text-muted-foreground">
                    {language === 'tn' ? 'الصلاحيّات متاعك' : 'Vos rôles'}
                  </Label>
                  <div className="flex gap-2 mt-2">
                    {roles.map((r, i) => (
                      <Badge key={i} variant={r.role === 'admin' ? 'default' : 'secondary'}>
                        {r.role === 'admin' && <Shield className="h-3 w-3 me-1" />}
                        {r.role === 'instructor' && <GraduationCap className="h-3 w-3 me-1" />}
                        {r.role === 'user' && <User className="h-3 w-3 me-1" />}
                        {r.role === 'admin' ? (language === 'tn' ? 'مدير' : 'Admin') :
                         r.role === 'instructor' ? (language === 'tn' ? 'معلم' : 'Moniteur') :
                         (language === 'tn' ? 'مستخدم' : 'Utilisateur')}
                      </Badge>
                    ))}
                    {roles.length === 0 && <Badge variant="outline">{language === 'tn' ? 'مستخدم' : 'Utilisateur'}</Badge>}
                  </div>
                </div>
                <Separator />
                <div className="space-y-2">
                  <Label>{language === 'tn' ? 'بدّل كلمة السر' : 'Changer le mot de passe'}</Label>
                  <Input type="password" autoComplete="new-password" aria-label={localize('Nouveau mot de passe', 'كلمة سرّ جديدة')} value={password} onChange={event => setPassword(event.target.value)} placeholder={language === 'tn' ? 'كلمة سر جديدة' : 'Nouveau mot de passe'} />
                  <Input type="password" autoComplete="new-password" aria-label={localize('Confirmer le mot de passe', 'أكّد كلمة السرّ')} value={passwordConfirmation} onChange={event => setPasswordConfirmation(event.target.value)} placeholder={language === 'tn' ? 'أكّد كلمة السر' : 'Confirmer le mot de passe'} />
                  <Button variant="outline" className="w-full" onClick={handleSavePassword} disabled={isLoading || !password || !passwordConfirmation}>
                    {language === 'tn' ? 'بدّل كلمة السرّ' : 'Mettre à jour le mot de passe'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Preferences Tab */}
        <TabsContent value="preferences">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Languages className="h-5 w-5" />
                  {t.settings.language}
                </CardTitle>
                <CardDescription>
                  {language === 'tn' ? 'اختار اللّغة اللي تحب تستعملها' : "Choisissez votre langue d'affichage"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex gap-3">
                  <Button 
                    variant={language === 'fr' ? 'default' : 'outline'} 
                    onClick={() => setLanguage('fr')} 
                    className="flex-1"
                  >
                    {t.settings.french}
                  </Button>
                  <Button 
                    variant={language === 'tn' ? 'default' : 'outline'} 
                    onClick={() => setLanguage('tn')} 
                    className="flex-1"
                  >
                    {t.settings.tunisian}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {isDark ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                  {language === 'tn' ? 'المظهر' : 'Apparence'}
                </CardTitle>
                <CardDescription>
                  {language === 'tn' ? 'بدّل مظهر التطبيق كيما تحب' : "Personnalisez l'apparence de l'application"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <Label htmlFor="appearance-dark">{t.settings.darkMode}</Label>
                    <p className="text-sm text-muted-foreground">
                      {language === 'tn' ? 'استعمل المظهر الغامق' : 'Activer le thème sombre'}
                    </p>
                  </div>
                  <Switch id="appearance-dark" checked={isDark} onCheckedChange={toggleDarkMode} />
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Branding Tab (Admin only) */}
        {isAdmin && (
          <TabsContent value="branding">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Palette className="h-5 w-5" />
                  {language === 'tn' ? 'ألوان المدرسة واللّوڨو' : 'Personnalisation de la marque'}
                </CardTitle>
                <CardDescription>
                  {language === 'tn' ? 'اختار الألوان واللّوڨو متاع مدرستك' : 'Personnalisez les couleurs et le logo de votre école'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label>{language === 'tn' ? 'اسم المدرسة' : 'Nom de l\'école'}</Label>
                    <Input 
                      value={schoolSettings.schoolName}
                      onChange={(e) => setSchoolSettings({...schoolSettings, schoolName: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="school-logo-url">{language === 'tn' ? 'لينك اللّوڨو' : 'URL du logo'}</Label>
                    <Input id="school-logo-url" type="url" value={brandingSettings.logoUrl}
                      onChange={event => setBrandingSettings(previous => ({ ...previous, logoUrl: event.target.value }))} />
                  </div>
                </div>

                <Separator />

                <div>
                  <h3 className="font-medium mb-4">{language === 'tn' ? 'الألوان' : 'Couleurs'}</h3>
                  <div className="grid gap-4 md:grid-cols-2">
                    <BrandColorField id="branding-primary" label={localize('Couleur principale', 'اللون الرئيسي')}
                      pickerLabel={localize('Choisir la couleur principale', 'اختار اللون الرئيسي')}
                      value={brandingSettings.primaryColor} fallback={theme.primaryColor} disabled={isLoading || !settingsReady}
                      onChange={primaryColor => setBrandingSettings(previous => ({ ...previous, primaryColor }))} />
                    <BrandColorField id="branding-secondary" label={localize('Couleur secondaire', 'اللون الثانوي')}
                      pickerLabel={localize('Choisir la couleur secondaire', 'اختار اللون الثانوي')}
                      value={brandingSettings.secondaryColor} fallback={theme.secondaryColor} disabled={isLoading || !settingsReady}
                      onChange={secondaryColor => setBrandingSettings(previous => ({ ...previous, secondaryColor }))} />
                  </div>
                </div>

                <div aria-labelledby="branding-preview-title" role="group" className="space-y-3 rounded-lg border bg-background p-4" style={previewStyle}>
                  <p id="branding-preview-title" className="text-sm font-medium">{localize('Aperçu des couleurs', 'شوف الألوان كيفاش يظهرو')}</p>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
                      {localize('Action principale', 'الزرّ الرئيسي')}
                    </span>
                    <span className="rounded-lg bg-secondary px-4 py-2 text-sm font-medium text-secondary-foreground">
                      {localize('Action secondaire', 'الزرّ الثانوي')}
                    </span>
                  </div>
                </div>

                <Button onClick={handleSaveBranding} disabled={isLoading || !settingsReady || !primaryColor || !secondaryColor}>
                  {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                  <Save className="me-2 h-4 w-4" />
                  {language === 'tn' ? 'احفظ العلامة' : 'Enregistrer le branding'}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* School Settings Tab (Admin only) */}
        {isAdmin && (
          <TabsContent value="school">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-5 w-5" />
                  {language === 'tn' ? 'إعدادات المدرسة' : 'Paramètres de l\'école'}
                </CardTitle>
                <CardDescription>
                  {language === 'tn' ? 'معلومات مدرستك' : 'Configurez les informations de votre auto-école'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="school-phone">{language === 'tn' ? 'التيليفون' : 'Téléphone'}</Label>
                    <Input 
                      id="school-phone" value={schoolSettings.phone}
                      onChange={(e) => setSchoolSettings({...schoolSettings, phone: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="school-email">{language === 'tn' ? 'الإيميل' : 'Email'}</Label>
                    <Input 
                      id="school-email" type="email"
                      value={schoolSettings.email}
                      onChange={(e) => setSchoolSettings({...schoolSettings, email: e.target.value})}
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label htmlFor="school-address">{language === 'tn' ? 'العنوان' : 'Adresse'}</Label>
                    <Input 
                      id="school-address" value={schoolSettings.address}
                      onChange={(e) => setSchoolSettings({...schoolSettings, address: e.target.value})}
                    />
                  </div>
                </div>

                <Separator />

                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label>{language === 'tn' ? 'مدّة الحصّة بالدقيقة' : 'Durée de leçon par défaut (min)'}</Label>
                    <Select 
                      value={schoolSettings.defaultLessonDuration.toString()}
                      onValueChange={(v) => setSchoolSettings({...schoolSettings, defaultLessonDuration: parseInt(v)})}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="45">45 {language === 'tn' ? 'دقيقة' : 'minutes'}</SelectItem>
                        <SelectItem value="60">60 {language === 'tn' ? 'دقيقة' : 'minutes'}</SelectItem>
                        <SelectItem value="90">90 {language === 'tn' ? 'دقيقة' : 'minutes'}</SelectItem>
                        <SelectItem value="120">120 {language === 'tn' ? 'دقيقة' : 'minutes'}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="school-capacity">{language === 'tn' ? 'أقصى عدد حصص في النهار لكلّ معلّم' : 'Max leçons/jour/moniteur'}</Label>
                    <Input 
                      id="school-capacity" type="number"
                      min={1}
                      max={100}
                      value={schoolSettings.maxLessonsPerDay}
                      onChange={(e) => setSchoolSettings({...schoolSettings, maxLessonsPerDay: parseInt(e.target.value)})}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>{language === 'tn' ? 'أنواع الرخص' : 'Types de permis proposés'}</Label>
                    <div className="flex gap-2 flex-wrap">
                      {['A', 'B', 'C', 'D', 'E'].map(type => (
                        <Button type="button" size="sm"
                          key={type}
                          aria-pressed={schoolSettings.licenseTypes.includes(type)}
                          variant={schoolSettings.licenseTypes.includes(type) ? 'default' : 'outline'}
                          className="cursor-pointer"
                          onClick={() => {
                            const types = schoolSettings.licenseTypes.includes(type)
                              ? schoolSettings.licenseTypes.filter(t => t !== type)
                              : [...schoolSettings.licenseTypes, type];
                            setSchoolSettings({...schoolSettings, licenseTypes: types});
                          }}
                        >
                          {language === 'tn' ? 'رخصة' : 'Permis'} {type}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>

                <Button onClick={() => handleSaveSchoolSettings('school')} disabled={isLoading || !savedSettings}>
                  {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                  <Save className="me-2 h-4 w-4" />
                  {t.common.save}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Pricing Tab (Admin only) */}
        {isAdmin && (
          <TabsContent value="pricing">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CreditCard className="h-5 w-5" />
                  {language === 'tn' ? 'الأسعار' : 'Grille tarifaire'}
                </CardTitle>
                <CardDescription>
                  {language === 'tn' ? 'حطّ سوم الحصص والامتحانات' : 'Définissez vos tarifs pour les leçons et examens'}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <h3 className="font-medium mb-4">{language === 'tn' ? 'سوم الحصص' : 'Prix des leçons'} (TND)</h3>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-2">
                      <Label>{language === 'tn' ? 'رخصة B' : 'Permis B (voiture)'}</Label>
                      <div className="relative">
                        <Input 
                          type="number"
                          value={pricingSettings.lessonPriceB}
                          onChange={(e) => setPricingSettings({...pricingSettings, lessonPriceB: parseFloat(e.target.value)})}
                        />
                        <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">TND/h</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>{language === 'tn' ? 'رخصة A' : 'Permis A (moto)'}</Label>
                      <div className="relative">
                        <Input 
                          type="number"
                          value={pricingSettings.lessonPriceA}
                          onChange={(e) => setPricingSettings({...pricingSettings, lessonPriceA: parseFloat(e.target.value)})}
                        />
                        <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">TND/h</span>
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                <div>
                  <h3 className="font-medium mb-4">{language === 'tn' ? 'الباكجات' : 'Forfaits'}</h3>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-2">
                      <Label>{language === 'tn' ? 'باكج 10 ساعات' : 'Forfait 10h'}</Label>
                      <div className="relative">
                        <Input 
                          type="number"
                          value={pricingSettings.packagePrice10h}
                          onChange={(e) => setPricingSettings({...pricingSettings, packagePrice10h: parseFloat(e.target.value)})}
                        />
                        <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">TND</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>{language === 'tn' ? 'باكج 20 ساعة' : 'Forfait 20h'}</Label>
                      <div className="relative">
                        <Input 
                          type="number"
                          value={pricingSettings.packagePrice20h}
                          onChange={(e) => setPricingSettings({...pricingSettings, packagePrice20h: parseFloat(e.target.value)})}
                        />
                        <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">TND</span>
                      </div>
                    </div>
                  </div>
                </div>

                <Separator />

                <div>
                  <h3 className="font-medium mb-4">{language === 'tn' ? 'مصاريف الامتحانات' : "Frais d'examen"}</h3>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    <div className="space-y-2">
                      <Label>{language === 'tn' ? 'امتحان الكود' : 'Examen code'}</Label>
                      <div className="relative">
                        <Input 
                          type="number"
                          value={pricingSettings.examFeeTheory}
                          onChange={(e) => setPricingSettings({...pricingSettings, examFeeTheory: parseFloat(e.target.value)})}
                        />
                        <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">TND</span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>{language === 'tn' ? 'امتحان السياقة' : 'Examen conduite'}</Label>
                      <div className="relative">
                        <Input 
                          type="number"
                          value={pricingSettings.examFeePractical}
                          onChange={(e) => setPricingSettings({...pricingSettings, examFeePractical: parseFloat(e.target.value)})}
                        />
                        <span className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">TND</span>
                      </div>
                    </div>
                  </div>
                </div>

                <Button onClick={() => handleSaveSchoolSettings('pricing')} disabled={isLoading || !savedSettings}>
                  {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                  <Save className="me-2 h-4 w-4" />
                  {t.common.save}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Notifications Tab (Admin only) */}
        {isAdmin && (
          <TabsContent value="notifications" className="space-y-4">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  {language === 'tn' ? 'خيارات التنبيهات' : 'Préférences de notification'}
                </CardTitle>
                <CardDescription>
                  {localize('Les rappels sont envoyés aux élèves qui ont une adresse email, une fois l’expéditeur configuré.', 'التذكيرات تتبعث للتلامذة اللي عندهم إيميل، كي يتفعّل عنوان الإرسال.')}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label htmlFor="lesson-email-reminder">{language === 'tn' ? 'تذكير بالحصّة بالإيميل' : 'Rappel de leçon par email'}</Label>
                      <p className="text-sm text-muted-foreground" id="lesson-email-reminder-description">
                        {language === 'tn' ? 'ابعث إيميل قبل كلّ حصّة بـ24 ساعة' : 'Envoyer un email 24h avant chaque leçon'}
                      </p>
                    </div>
                    <Switch 
                      id="lesson-email-reminder"
                      aria-describedby="lesson-email-reminder-description"
                      checked={notifications.emailLessonReminder}
                      onCheckedChange={(v) => setNotifications({...notifications, emailLessonReminder: v})}
                    />
                  </div>
                  <Separator />
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label htmlFor="exam-email-reminder">{language === 'tn' ? 'تذكير بالامتحان بالإيميل' : 'Rappel d’examen par email'}</Label>
                      <p className="text-sm text-muted-foreground" id="exam-email-reminder-description">
                        {language === 'tn' ? 'ابعث إيميل 48 ساعة قبل الامتحان' : "Envoyer un email 48h avant l'examen"}
                      </p>
                    </div>
                    <Switch 
                      id="exam-email-reminder"
                      aria-describedby="exam-email-reminder-description"
                      checked={notifications.emailExamReminder}
                      onCheckedChange={(v) => setNotifications({...notifications, emailExamReminder: v})}
                    />
                  </div>
                </div>

                <Button onClick={() => handleSaveSchoolSettings('notifications')} disabled={isLoading || !savedSettings}>
                  {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                  <Save className="me-2 h-4 w-4" />
                  {t.common.save}
                </Button>
              </CardContent>
            </Card>
            <ReminderActivity />
          </TabsContent>
        )}
      </Tabs>

      {/* Logout */}
      <Card className="shadow-card">
        <CardContent className="p-6">
          <Button variant="destructive" className="gap-2" onClick={signOut}>
            <LogOut className="h-4 w-4" />
            {t.nav.logout}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default Settings;
