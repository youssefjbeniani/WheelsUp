import { errorMessage, fieldErrorMessage } from '@/lib/errors';
import type { LucideIcon } from 'lucide-react';
import type { Tables } from '@/integrations/supabase/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { phoneNumber, schoolDate } from '@/lib/school';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2, User, Phone, Mail, MapPin, CreditCard, FileText, CheckCircle2, AlertCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

const FormField = ({ 
    id,
    label, 
    error, 
    icon: Icon, 
    required, 
    hint,
    children 
  }: { 
    id: string;
    label: string; 
    error?: string; 
    icon?: LucideIcon;
    required?: boolean;
    hint?: string;
    children: React.ReactNode;
  }) => (
    <div className="space-y-2">
      <Label htmlFor={id} className="text-sm font-medium flex items-center gap-2">
        {Icon && <Icon className="h-4 w-4 text-muted-foreground" />}
        {label}
        {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
      {hint && !error && (
        <p className="text-xs text-muted-foreground">{hint}</p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive flex items-center gap-1">
          <AlertCircle className="h-3 w-3" />
          {error}
        </p>
      )}
    </div>
  );

const studentSchema = z.object({
  first_name: z.string().trim().min(1, 'Prénom requis').max(100),
  last_name: z.string().trim().min(1, 'Nom requis').max(100),
  email: z.string().trim().email('Email invalide').optional().or(z.literal('')),
  phone: phoneNumber,
  date_of_birth: z.string().refine(value => !value || value < schoolDate(), 'La date de naissance doit être passée').optional(),
  address: z.string().max(500).optional(),
  cin: z.string().max(20).optional(),
  license_type: z.string().default('B'),
  status: z.enum(['active', 'inactive', 'graduated', 'suspended']).default('active'),
  theory_progress: z.number().int().min(0).max(100),
  practical_progress: z.number().int().min(0).max(100),
  notes: z.string().max(1000).optional(),
});

type StudentFormData = z.infer<typeof studentSchema>;

interface StudentFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student?: Partial<Tables<'students'>>;
  onSuccess: () => void;
}

export function StudentForm({ open, onOpenChange, student, onSuccess }: StudentFormProps) {
  const { t, dir, text: localize, language } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: offeredPermits } = useQuery({
    queryKey: ['school-permits'],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.from('school_settings').select('license_types').order('id').limit(1).single();
      if (error) throw error;
      return data.license_types;
    },
  });
  const permits = offeredPermits ?? ['A', 'B', 'C', 'D'];
  const permitChoices = student?.license_type && !permits.includes(student.license_type) ? [...permits, student.license_type] : permits;
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<z.input<typeof studentSchema>, unknown, StudentFormData>({
    resolver: zodResolver(studentSchema),
    mode: 'onChange',
    defaultValues: {
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      date_of_birth: '',
      address: '',
      cin: '',
      license_type: 'B',
      status: 'active',
      theory_progress: 0,
      practical_progress: 0,
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (student) {
      reset({
        first_name: student.first_name || '',
        last_name: student.last_name || '',
        email: student.email || '',
        phone: student.phone || '',
        date_of_birth: student.date_of_birth || '',
        address: student.address || '',
        cin: student.cin || '',
        license_type: student.license_type || 'B',
        status: studentSchema.shape.status.catch('active').parse(student.status),
        theory_progress: student.theory_progress ?? 0,
        practical_progress: student.practical_progress ?? 0,
        notes: student.notes || '',
      });
    } else {
      reset({
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        date_of_birth: '',
        address: '',
        cin: '',
        license_type: 'B',
        status: 'active',
        theory_progress: 0,
      practical_progress: 0,
      notes: '',
      });
    }
  }, [open, student, reset]);

  const onSubmit = async (data: StudentFormData) => {
    if (!permitChoices.includes(data.license_type)) {
      toast({ title: t.common.error, description: localize('Sélectionnez une catégorie de permis proposée.', "اختار صنف برمي موجود في المدرسة."), variant: 'destructive' });
      return;
    }
    setIsLoading(true);
    try {
      if (student?.id) {
        const { error } = await supabase
          .from('students')
          .update({
            first_name: data.first_name,
            last_name: data.last_name,
            phone: data.phone,
            email: data.email || null,
            date_of_birth: data.date_of_birth || null,
            address: data.address || null,
            cin: data.cin || null,
            license_type: data.license_type,
            status: data.status,
            theory_progress: data.theory_progress,
            practical_progress: data.practical_progress,
            notes: data.notes || null,
          })
          .eq('id', student.id).select('id').single();

        if (error) throw error;

        toast({
          title: t.common.success,
          description: dir === 'rtl' ? 'تبدّلت معلومات التلميذ.' : 'Élève modifié avec succès',
        });
      } else {
        const { error } = await supabase
          .from('students')
          .insert({
            first_name: data.first_name,
            last_name: data.last_name,
            phone: data.phone,
            email: data.email || null,
            date_of_birth: data.date_of_birth || null,
            address: data.address || null,
            cin: data.cin || null,
            license_type: data.license_type,
            status: data.status,
            theory_progress: data.theory_progress,
            practical_progress: data.practical_progress,
            notes: data.notes || null,
          });

        if (error) throw error;

        toast({
          title: t.common.success,
          description: dir === 'rtl' ? 'ترسّم التلميذ.' : 'Élève ajouté avec succès',
        });
      }

      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","lesson-resources","recent-students","student-history","student-record"].includes(String(queryKey[0])) });
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };


  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px] max-h-[90vh] overflow-y-auto p-0" dir={dir}>
        <DialogHeader className="p-6 pb-4 border-b bg-muted/30">
          <DialogTitle className="text-xl font-semibold flex items-center gap-2">
            <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
              <User className="h-5 w-5 text-primary" />
            </div>
            {student?.id ? t.students.editStudent : t.students.newStudent}
          </DialogTitle>
          <DialogDescription>
            {dir === 'rtl' 
              ? 'املأ المعلومات باش تسجل تلميذ جديد'
              : 'Remplissez les informations pour enregistrer un élève'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-6">
          {/* Personal Information */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-foreground">
              {dir === 'rtl' ? 'معلوماتك الشخصيّة' : 'Informations personnelles'}
            </h3>
            
            <div className="grid grid-cols-2 gap-4">
              <FormField id="student-first_name" 
                label={t.students.firstName} 
                error={fieldErrorMessage(errors.first_name?.message, language)}
                icon={User}
                required
              >
                <Input id="student-first_name" aria-invalid={!!errors.first_name} aria-describedby={errors.first_name ? "student-first_name-error" : undefined}
                  {...register('first_name')}
                  placeholder={dir === 'rtl' ? 'الاسم' : 'Prénom'}
                  className={cn(errors.first_name && 'border-destructive focus:ring-destructive/20')}
                />
              </FormField>

              <FormField id="student-last_name" 
                label={t.students.lastName} 
                error={fieldErrorMessage(errors.last_name?.message, language)}
                required
              >
                <Input id="student-last_name" aria-invalid={!!errors.last_name} aria-describedby={errors.last_name ? "student-last_name-error" : undefined}
                  {...register('last_name')}
                  placeholder={dir === 'rtl' ? 'اللقب' : 'Nom'}
                  className={cn(errors.last_name && 'border-destructive focus:ring-destructive/20')}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField id="student-phone" 
                label={t.students.phone} 
                error={fieldErrorMessage(errors.phone?.message, language)}
                icon={Phone}
                required
              >
                <Input id="student-phone" aria-invalid={!!errors.phone} aria-describedby={errors.phone ? "student-phone-error" : undefined}
                  {...register('phone')}
                  placeholder="XX XXX XXX"
                  className={cn(errors.phone && 'border-destructive focus:ring-destructive/20')}
                />
              </FormField>

              <FormField id="student-email" 
                label={t.students.email} 
                error={fieldErrorMessage(errors.email?.message, language)}
                icon={Mail}
              >
                <Input id="student-email" aria-invalid={!!errors.email} aria-describedby={errors.email ? "student-email-error" : undefined}
                  type="email"
                  {...register('email')}
                  placeholder="email@exemple.com"
                  className={cn(errors.email && 'border-destructive focus:ring-destructive/20')}
                />
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField id="student-date_of_birth" label={t.students.dateOfBirth}>
                <Input id="student-date_of_birth"
                  type="date"
                  {...register('date_of_birth')}
                />
              </FormField>

              <FormField id="student-cin" 
                label={t.students.cin}
                icon={CreditCard}
                hint={dir === 'rtl' ? 'رقم بطاقة التعريف' : 'Numéro CIN'}
              >
                <Input id="student-cin" {...register('cin')} placeholder="XXXXXXXX" />
              </FormField>
            </div>

            <FormField id="student-address" 
              label={t.students.address}
              icon={MapPin}
            >
              <Input id="student-address" 
                {...register('address')} 
                placeholder={dir === 'rtl' ? 'العنوان الكامل' : 'Adresse complète'}
              />
            </FormField>
          </div>

          {/* Registration Details */}
          <div className="space-y-4 pt-4 border-t">
            <h3 className="text-sm font-semibold text-foreground">
              {dir === 'rtl' ? 'تفاصيل التسجيل' : 'Détails d\'inscription'}
            </h3>

            <div className="grid grid-cols-2 gap-4">
              <FormField id="student-license_type" label={t.students.licenseType}>
                <Select
                  value={watch('license_type')}
                  onValueChange={(value) => setValue('license_type', value)}
                >
                  <SelectTrigger id="student-license_type">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {permitChoices.map(type => <SelectItem key={type} value={type}>{t.students.licenseType} {type}</SelectItem>)}
                  </SelectContent>
                </Select>
              </FormField>

              <FormField id="student-status" label={t.common.status}>
                <Select
                  value={watch('status')}
                  onValueChange={(value) => setValue('status', studentSchema.shape.status.parse(value))}
                >
                  <SelectTrigger id="student-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-success" />
                        {t.students.statusActive}
                      </span>
                    </SelectItem>
                    <SelectItem value="inactive">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-muted-foreground" />
                        {t.students.statusInactive}
                      </span>
                    </SelectItem>
                    <SelectItem value="graduated">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-primary" />
                        {t.students.statusGraduated}
                      </span>
                    </SelectItem>
                    <SelectItem value="suspended">
                      <span className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-destructive" />
                        {t.students.statusSuspended}
                      </span>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <FormField id="student-theory-progress" label={dir === 'rtl' ? 'تقدم الكود (%)' : 'Progression code (%)'}>
                <Input id="student-theory-progress" type="number" min={0} max={100} required {...register('theory_progress', { valueAsNumber: true })} />
              </FormField>
              <FormField id="student-practical-progress" label={dir === 'rtl' ? 'تقدم السياقة (%)' : 'Progression conduite (%)'}>
                <Input id="student-practical-progress" type="number" min={0} max={100} required {...register('practical_progress', { valueAsNumber: true })} />
              </FormField>
            </div>
            <FormField id="student-notes" 
              label={t.common.notes}
              icon={FileText}
            >
              <Textarea id="student-notes" 
                {...register('notes')} 
                rows={3} 
                placeholder={dir === 'rtl' ? 'ملاحظات إضافية...' : 'Notes supplémentaires...'}
              />
            </FormField>
          </div>

          {/* Actions */}
          <div className="flex gap-3 justify-end pt-4 border-t">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => onOpenChange(false)}
              className="min-w-[100px]"
            >
              {t.common.cancel}
            </Button>
            <Button 
              type="submit" 
              disabled={isLoading}
              className="min-w-[120px]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {dir === 'rtl' ? 'قاعد يتسجّل…' : 'En cours...'}
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  {t.common.save}
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
