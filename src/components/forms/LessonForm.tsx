import { readPages } from '@/lib/readPages';
import { errorMessage, errorCode, fieldErrorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { useState, useEffect, useRef } from 'react';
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
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { VehicleForm } from './VehicleForm';
import { lessonTypes, lessonTypeLabel } from '@/lib/training-types';

const lessonSchema = z.object({
  student_id: z.string().min(1, 'Élève requis'),
  instructor_id: z.string().optional(),
  vehicle_id: z.string().optional(),
  lesson_type: z.enum(lessonTypes).default('practical'),
  scheduled_date: z.string().min(1, 'Date requise'),
  start_time: z.string().min(1, 'Heure de début requise'),
  end_time: z.string().min(1, 'Heure de fin requise'),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'no_show']).default('scheduled'),
  notes: z.string().max(1000).optional(),
}).superRefine((data, context) => {
  if (data.end_time <= data.start_time) {
    context.addIssue({ code: 'custom', path: ['end_time'], message: 'La fin doit suivre le début.' });
  }
  if (data.status === 'scheduled' && data.lesson_type !== 'theory') {
    if (!data.instructor_id) context.addIssue({ code: 'custom', path: ['instructor_id'], message: 'Moniteur requis pour ce cours.' });
    if (!data.vehicle_id) context.addIssue({ code: 'custom', path: ['vehicle_id'], message: 'Véhicule requis pour ce cours.' });
  }
});

type LessonFormData = z.infer<typeof lessonSchema>;

type VehicleDocuments = Pick<Tables<'vehicles'>, 'insurance_expiry' | 'technical_inspection_expiry' | 'inspection_exempt'>;

function vehicleDocumentIssue(vehicle: VehicleDocuments, date: string) {
  if (!vehicle.insurance_expiry) return 'insurance-missing';
  if (date && vehicle.insurance_expiry < date) return 'insurance-expired';
  if (vehicle.inspection_exempt) return null;
  if (!vehicle.technical_inspection_expiry) return 'inspection-missing';
  if (date && vehicle.technical_inspection_expiry < date) return 'inspection-expired';
  return null;
}

function checksVehicleDocuments(data: LessonFormData, original?: Partial<Tables<'lessons'>>) {
  if (data.status !== 'scheduled' || data.lesson_type === 'theory') return false;
  if (!original?.id) return true;

  // The database rechecks edited bookings when an assignment, date, time, type or status changes.
  const comparableTime = (time: string | null | undefined) => time?.replace(/(:\d{2}):00(?:\.0+)?$/, '$1');
  return data.student_id !== original.student_id
    || (data.instructor_id || null) !== original.instructor_id
    || (data.vehicle_id || null) !== original.vehicle_id
    || data.scheduled_date !== original.scheduled_date
    || comparableTime(data.start_time) !== comparableTime(original.start_time)
    || comparableTime(data.end_time) !== comparableTime(original.end_time)
    || data.lesson_type !== original.lesson_type
    || data.status !== original.status;
}

interface LessonFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lesson?: Partial<Tables<'lessons'>>;
  onSuccess: () => void;
}

export function LessonForm({ open, onOpenChange, lesson, onSuccess }: LessonFormProps) {
  const { t, text: localize, language } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [documentsVehicleId, setDocumentsVehicleId] = useState<string>();
  const vehicleTrigger = useRef<HTMLButtonElement>(null);
  const { data: duration = 60 } = useQuery({
    queryKey: ['lesson-default-duration'],
    enabled: open && !lesson,
    queryFn: async () => {
      const { data, error } = await supabase.from('school_settings').select('lesson_duration_minutes').limit(1).single();
      if (error) throw error;
      return data.lesson_duration_minutes;
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getFieldState,
    watch,
    formState: { errors },
  } = useForm<z.input<typeof lessonSchema>, unknown, LessonFormData>({
    resolver: zodResolver(lessonSchema),
    defaultValues: {
      student_id: '',
      instructor_id: '',
      vehicle_id: '',
      lesson_type: 'practical',
      scheduled_date: '',
      start_time: '09:00',
      end_time: '10:00',
      status: 'scheduled',
      notes: '',
    },
  });

  const { data: resources, isError: resourcesError } = useQuery({
    queryKey: ['lesson-resources'],
    enabled: open,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const [students, instructors, vehicles] = await Promise.all([
        readPages((from, to) => supabase.from('students').select('id, first_name, last_name').eq('status', 'active').order('id').range(from, to).abortSignal(signal)),
        readPages((from, to) => supabase.from('instructors').select('id, first_name, last_name').eq('status', 'active').order('id').range(from, to).abortSignal(signal)),
        readPages((from, to) => supabase.from('vehicles')
          .select('id, brand, model, license_plate, insurance_expiry, technical_inspection_expiry, inspection_exempt')
          .in('status', ['available','in_use']).order('id').range(from, to).abortSignal(signal)),
      ]);
      return { students, instructors, vehicles };
    },
  });
  const { students = [], instructors = [], vehicles = [] } = resources ?? {};
  const form = watch();
  const selectedVehicle = vehicles.find(vehicle => vehicle.id === form.vehicle_id);
  const validateDocuments = checksVehicleDocuments({
    ...form,
    lesson_type: form.lesson_type ?? 'practical',
    status: form.status ?? 'scheduled',
  }, lesson);
  const documentIssue = selectedVehicle && validateDocuments ? vehicleDocumentIssue(selectedVehicle, form.scheduled_date) : null;
  const { data: vehicleForEdit, isFetching: loadingDocuments, isError: documentsError, refetch: retryDocuments } = useQuery({
    queryKey: ['lesson-vehicle-edit', documentsVehicleId],
    enabled: open && Boolean(documentsVehicleId),
    gcTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('vehicles').select('*').eq('id', documentsVehicleId).abortSignal(signal).single();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (!open) {
      setDocumentsVehicleId(undefined);
      return;
    }
    if (lesson) {
      reset({
        student_id: lesson.student_id || '',
        instructor_id: lesson.instructor_id || '',
        vehicle_id: lesson.vehicle_id || '',
        lesson_type: lessonSchema.shape.lesson_type.catch('practical').parse(lesson.lesson_type),
        scheduled_date: lesson.scheduled_date || '',
        start_time: lesson.start_time || '09:00',
        end_time: lesson.end_time || '10:00',
        status: lessonSchema.shape.status.catch('scheduled').parse(lesson.status),
        notes: lesson.notes || '',
      });
    } else {
      reset({
        student_id: '',
        instructor_id: '',
        vehicle_id: '',
        lesson_type: 'practical',
        scheduled_date: '',
        start_time: '09:00',
        end_time: '10:00',
        status: 'scheduled',
        notes: '',
      });
    }
  }, [open, lesson, reset]);

  useEffect(() => {
    if (!open || lesson?.id || getFieldState('end_time').isDirty) return;
    const [hour, minute] = (lesson?.start_time ?? '09:00').split(':').map(Number);
    const total = Math.min(hour * 60 + minute + duration, 23 * 60 + 59);
    setValue('end_time', [Math.floor(total / 60), total % 60].map(value => String(value).padStart(2, '0')).join(':'), { shouldDirty: false });
  }, [open, lesson, duration, getFieldState, setValue]);

  const onSubmit = async (data: LessonFormData) => {
    const vehicle = vehicles.find(item => item.id === data.vehicle_id);
    if (vehicle && checksVehicleDocuments(data, lesson) && vehicleDocumentIssue(vehicle, data.scheduled_date)) {
      vehicleTrigger.current?.focus();
      return;
    }
    setIsLoading(true);
    try {
      const insertData = {
        student_id: data.student_id,
        instructor_id: data.instructor_id || null,
        vehicle_id: data.vehicle_id || null,
        lesson_type: data.lesson_type,
        scheduled_date: data.scheduled_date,
        start_time: data.start_time,
        end_time: data.end_time,
        status: data.status,
        notes: data.notes || null,
      };

      if (lesson?.id) {
        const { error } = await supabase
          .from('lessons')
          .update(insertData)
          .eq('id', lesson.id).select('id').single();

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Leçon modifiée avec succès', "تبدّلت الحصّة."),
        });
      } else {
        const { error } = await supabase
          .from('lessons')
          .insert(insertData);

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Leçon planifiée avec succès', "تبرمجت الحصّة."),
        });
      }

      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","upcoming-lessons","student-history"].includes(String(queryKey[0])) });
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      if (errorCode(error) === '23514') {
        void queryClient.invalidateQueries({ queryKey: ['lesson-resources'] });
      }
      toast({
        title: t.common.error,
        description: errorCode(error) === '23P01' ? localize('Un élève, moniteur ou véhicule est déjà réservé sur ce créneau.', "التلميذ ولا المعلّم ولا الكرهبة عندهم حصّة في نفس الوقت.") : errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const documentLabels = {
    'insurance-missing': localize('Date de fin d’assurance manquante.', 'تاريخ نهاية التأمين موش مسجّل.'),
    'insurance-expired': localize('Assurance expirée à la date de la leçon.', 'التأمين يوفى قبل نهار الحصّة.'),
    'inspection-missing': localize('Date de fin de validité de la visite technique manquante.', 'تاريخ نهاية الفحص الفنّي موش مسجّل.'),
    'inspection-expired': localize('Visite technique expirée à la date de la leçon.', 'صلاحية الفحص الفنّي توفى قبل نهار الحصّة.'),
  };
  const vehicleError = documentIssue ? documentLabels[documentIssue] : fieldErrorMessage(errors.vehicle_id?.message, language);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {lesson?.id ? t.schedule.editLesson : t.schedule.newLesson}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {resourcesError && <p role="alert" className="text-sm text-destructive">{localize("Les élèves, moniteurs ou véhicules sont indisponibles.", "قوائم التلامذة والمعلّمين والكراهب ما تحمّلتش.")}</p>}
          <div className="space-y-2">
            <Label>{t.schedule.student} *</Label>
            <Select
              value={watch('student_id')}
              onValueChange={(value) => setValue('student_id', value)}
            >
              <SelectTrigger className={errors.student_id ? 'border-destructive' : ''}>
                <SelectValue placeholder={localize("Sélectionner un élève", "اختار تلميذ")} />
              </SelectTrigger>
              <SelectContent>
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.first_name} {student.last_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.student_id && (
              <p className="text-sm text-destructive">{fieldErrorMessage(errors.student_id.message, language)}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="lesson-instructor">{t.schedule.instructor}</Label>
            <Select
              value={watch('instructor_id') || ''}
              onValueChange={(value) => setValue('instructor_id', value || undefined)}
            >
              <SelectTrigger id="lesson-instructor" aria-invalid={!!errors.instructor_id} aria-describedby={errors.instructor_id ? 'lesson-instructor-error' : undefined}>
                <SelectValue placeholder={localize("Sélectionner un moniteur", "اختار معلّم")} />
              </SelectTrigger>
              <SelectContent>
                {instructors.map((instructor) => (
                  <SelectItem key={instructor.id} value={instructor.id}>
                    {instructor.first_name} {instructor.last_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.instructor_id && <p id="lesson-instructor-error" role="alert" className="text-sm text-destructive">{fieldErrorMessage(errors.instructor_id.message, language)}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="lesson-vehicle">{t.schedule.vehicle}</Label>
            <Select
              value={form.vehicle_id || ''}
              onValueChange={(value) => {
                setDocumentsVehicleId(undefined);
                setValue('vehicle_id', value || undefined);
              }}
            >
              <SelectTrigger ref={vehicleTrigger} id="lesson-vehicle" aria-invalid={!!vehicleError} aria-describedby={vehicleError ? 'lesson-vehicle-error' : undefined}>
                <SelectValue placeholder={localize("Sélectionner un véhicule", "اختار كرهبة")}>
                  {selectedVehicle && `${selectedVehicle.brand} ${selectedVehicle.model} (${selectedVehicle.license_plate})`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {vehicles.map(vehicle => {
                  const issue = validateDocuments ? vehicleDocumentIssue(vehicle, form.scheduled_date) : null;
                  return <SelectItem key={vehicle.id} value={vehicle.id}>
                    {vehicle.brand} {vehicle.model} ({vehicle.license_plate})
                    {issue && <span className="block text-xs text-muted-foreground">{documentLabels[issue]}</span>}
                  </SelectItem>;
                })}
              </SelectContent>
            </Select>
            {vehicleError && <p id="lesson-vehicle-error" role="alert" className="text-sm text-destructive">{vehicleError}</p>}
            {documentIssue && selectedVehicle && (
              <Button type="button" size="sm" variant="outline" className="min-h-11" disabled={loadingDocuments}
                onClick={() => {
                  if (documentsError) void retryDocuments();
                  else setDocumentsVehicleId(selectedVehicle.id);
                }}>
                {loadingDocuments ? t.common.loading : localize('Modifier les documents du véhicule', 'بدّل وثايق الكرهبة')}
              </Button>
            )}
            {documentsError && <p role="alert" className="text-sm text-destructive">
              {localize('Les documents n’ont pas pu être chargés. Réessayez.', 'الوثايق ما تحمّلوش. عاود جرّب.')}
            </p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="lesson-type">{t.schedule.lessonType}</Label>
            <Select
              value={watch('lesson_type')}
              onValueChange={(value) => setValue('lesson_type', lessonSchema.shape.lesson_type.parse(value))}
            >
              <SelectTrigger id="lesson-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {lessonTypes.map(type => <SelectItem key={type} value={type}>{lessonTypeLabel(type, t.schedule)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="scheduled_date">{t.common.date} *</Label>
            <Input
              id="scheduled_date"
              type="date"
              {...register('scheduled_date')}
              className={errors.scheduled_date ? 'border-destructive' : ''}
            />
            {errors.scheduled_date && (
              <p className="text-sm text-destructive">{fieldErrorMessage(errors.scheduled_date.message, language)}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start_time">{t.schedule.startTime} *</Label>
              <Input
                id="start_time"
                type="time"
                {...register('start_time')}
                className={errors.start_time ? 'border-destructive' : ''}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="end_time">{t.schedule.endTime} *</Label>
              <Input
                id="end_time"
                type="time"
                {...register('end_time')}
                className={errors.end_time ? 'border-destructive' : ''}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t.common.status}</Label>
            <Select
              value={watch('status')}
              onValueChange={(value) => setValue('status', lessonSchema.shape.status.parse(value))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="scheduled">{t.schedule.scheduled}</SelectItem>
                <SelectItem value="completed">{t.schedule.completed}</SelectItem>
                <SelectItem value="cancelled">{t.schedule.cancelled}</SelectItem>
                <SelectItem value="no_show">{t.schedule.noShow}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t.common.notes}</Label>
            <Textarea id="notes" {...register('notes')} rows={3} />
          </div>

          <div className="flex gap-3 justify-end pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t.common.save}
            </Button>
          </div>
        </form>
      </DialogContent>
      {open && documentsVehicleId && vehicleForEdit && (
        <VehicleForm open vehicle={vehicleForEdit} initialTab="documents"
          onSuccess={() => setDocumentsVehicleId(undefined)}
          onOpenChange={next => { if (!next) setDocumentsVehicleId(undefined); }} />
      )}
    </Dialog>
  );
}
