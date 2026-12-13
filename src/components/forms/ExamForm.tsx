import { readPages } from '@/lib/readPages';
import { errorMessage, errorCode, fieldErrorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { schoolDate, schoolTime } from '@/lib/school';
import { examTypes, examTypeLabel } from '@/lib/training-types';

const examSchema = z.object({
  student_id: z.string().min(1, 'Élève requis'),
  exam_type: z.enum(examTypes),
  exam_date: z.string().min(1, 'Date requise'),
  exam_time: z.string().optional(),
  location: z.string().max(200).optional(),
  result: z.enum(['pass', 'fail', 'pending', 'absent']).default('pending'),
  score: z.string().refine(value => !value || /^\d{1,3}$/.test(value) && Number(value) <= 100, 'Entrez une note de 0 à 100').optional(),
  attempt_number: z.string().regex(/^[1-9]\d{0,5}$/, 'Entrez un numéro de tentative positif').default('1'),
  notes: z.string().max(1000).optional(),
}).superRefine((data, context) => {
  const hasScore = data.score !== undefined && data.score !== '';
  if (hasScore && data.result !== 'pass' && data.result !== 'fail') {
    context.addIssue({ code: 'custom', path: ['score'], message: 'Une note exige un résultat réussi ou échoué.' });
  }
  if (data.result !== 'pending' && `${data.exam_date} ${data.exam_time || '00:00'}` > `${schoolDate()} ${schoolTime()}`) {
    context.addIssue({ code: 'custom', path: ['exam_date'], message: 'Le résultat ne peut pas précéder l’examen.' });
  }
});

type ExamFormData = z.infer<typeof examSchema>;

interface ExamFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exam?: Partial<Tables<'exams'>>;
  onSuccess: () => void;
}

export function ExamForm({ open, onOpenChange, exam, onSuccess }: ExamFormProps) {
  const { t, text: localize, language } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<z.input<typeof examSchema>, unknown, ExamFormData>({
    resolver: zodResolver(examSchema),
    defaultValues: {
      student_id: '',
      exam_type: 'theory',
      exam_date: '',
      exam_time: '',
      location: '',
      result: 'pending',
      score: '',
      attempt_number: '1',
      notes: '',
    },
  });

  const { data: students = [], isError: choicesError } = useQuery({
    queryKey: ['students', 'form-choices'],
    enabled: open,
    queryFn: ({ signal }) => readPages((from, to) => supabase.from('students').select('id, first_name, last_name')
      .order('first_name').order('last_name').order('id').range(from, to).abortSignal(signal)),
  });

  useEffect(() => {
    if (!open) return;
    if (exam) {
      reset({
        student_id: exam.student_id || '',
        exam_type: examSchema.shape.exam_type.catch('theory').parse(exam.exam_type),
        exam_date: exam.exam_date || '',
        exam_time: exam.exam_time || '',
        location: exam.location || '',
        result: examSchema.shape.result.catch('pending').parse(exam.result),
        score: exam.score?.toString() || '',
        attempt_number: exam.attempt_number?.toString() || '1',
        notes: exam.notes || '',
      });
    } else {
      reset({
        student_id: '',
        exam_type: 'theory',
        exam_date: '',
        exam_time: '',
        location: '',
        result: 'pending',
        score: '',
        attempt_number: '1',
        notes: '',
      });
    }
  }, [open, exam, reset]);

  const onSubmit = async (data: ExamFormData) => {
    setIsLoading(true);
    try {
      const insertData = {
        student_id: data.student_id,
        exam_type: data.exam_type,
        exam_date: data.exam_date,
        exam_time: data.exam_time || null,
        location: data.location || null,
        result: data.result,
        score: data.score ? parseInt(data.score) : null,
        attempt_number: Number(data.attempt_number),
        notes: data.notes || null,
      };

      if (exam?.id) {
        const { error } = await supabase
          .from('exams')
          .update(insertData)
          .eq('id', exam.id).select('id').single();

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Examen modifié avec succès', "تبدّل الامتحان."),
        });
      } else {
        const { error } = await supabase
          .from('exams')
          .insert(insertData);

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Examen enregistré avec succès', "تسجّل الامتحان."),
        });
      }

      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","student-history"].includes(String(queryKey[0])) });
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorCode(error) === '23505' ? localize('Cette tentative existe déjà pour cet élève et ce type d’examen.', "المحاولة هاذي مسجّلة من قبل للتلميذ والصنف هذا.") : errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {exam?.id ? t.exams.editExam : t.exams.newExam}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {choicesError && <p role="alert" className="text-sm text-destructive">{localize("La liste des élèves est indisponible.", "قائمة التلامذة ما تحمّلتش.")}</p>}
          <div className="space-y-2">
            <Label>{t.exams.student} *</Label>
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
            <Label htmlFor="exam-type">{t.exams.examType} *</Label>
            <Select
              value={watch('exam_type')}
              onValueChange={(value) => setValue('exam_type', examSchema.shape.exam_type.parse(value))}
            >
              <SelectTrigger id="exam-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {examTypes.map(type => <SelectItem key={type} value={type}>{examTypeLabel(type, t.exams)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="exam_date">{t.exams.examDate} *</Label>
              <Input
                id="exam_date"
                type="date"
                {...register('exam_date')}
                className={errors.exam_date ? 'border-destructive' : ''}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="exam_time">{t.exams.examTime}</Label>
              <Input id="exam_time" type="time" {...register('exam_time')} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">{t.exams.location}</Label>
            <Input id="location" {...register('location')} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t.exams.result}</Label>
              <Select
                value={watch('result')}
                onValueChange={(value) => setValue('result', examSchema.shape.result.parse(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">{t.exams.pending}</SelectItem>
                  <SelectItem value="pass">{t.exams.pass}</SelectItem>
                  <SelectItem value="fail">{t.exams.fail}</SelectItem>
                  <SelectItem value="absent">{t.exams.absent}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="score">{t.exams.score}</Label>
              <Input
                id="score"
                type="number"
                min="0"
                max="100"
                {...register('score')}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="attempt_number">{t.exams.attemptNumber}</Label>
            <Input
              id="attempt_number"
              type="number"
              min="1"
              {...register('attempt_number')}
            />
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
    </Dialog>
  );
}
