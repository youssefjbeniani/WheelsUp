import { errorMessage, fieldErrorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { useQueryClient } from '@tanstack/react-query';
import { phoneNumber } from '@/lib/school';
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

const instructorSchema = z.object({
  first_name: z.string().trim().min(1, 'Prénom requis').max(100),
  last_name: z.string().trim().min(1, 'Nom requis').max(100),
  email: z.string().trim().email('Email invalide').optional().or(z.literal('')),
  phone: phoneNumber,
  license_number: z.string().max(50).optional(),
  specialization: z.string().default('B'),
  status: z.enum(['active', 'inactive', 'on_leave']).default('active'),
  hire_date: z.string().optional(),
  notes: z.string().max(1000).optional(),
});

type InstructorFormData = z.infer<typeof instructorSchema>;

interface InstructorFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instructor?: Partial<Tables<'instructors'>>;
  onSuccess: () => void;
}

export function InstructorForm({ open, onOpenChange, instructor, onSuccess }: InstructorFormProps) {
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
  } = useForm<z.input<typeof instructorSchema>, unknown, InstructorFormData>({
    resolver: zodResolver(instructorSchema),
    defaultValues: {
      first_name: '',
      last_name: '',
      email: '',
      phone: '',
      license_number: '',
      specialization: 'B',
      status: 'active',
      hire_date: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (instructor) {
      reset({
        first_name: instructor.first_name || '',
        last_name: instructor.last_name || '',
        email: instructor.email || '',
        phone: instructor.phone || '',
        license_number: instructor.license_number || '',
        specialization: instructor.specialization || 'B',
        status: instructorSchema.shape.status.catch('active').parse(instructor.status),
        hire_date: instructor.hire_date || '',
        notes: instructor.notes || '',
      });
    } else {
      reset({
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        license_number: '',
        specialization: 'B',
        status: 'active',
        hire_date: '',
        notes: '',
      });
    }
  }, [open, instructor, reset]);

  const onSubmit = async (data: InstructorFormData) => {
    setIsLoading(true);
    try {
      if (instructor?.id) {
        const { error } = await supabase
          .from('instructors')
          .update({
            first_name: data.first_name,
            last_name: data.last_name,
            phone: data.phone,
            email: data.email || null,
            license_number: data.license_number || null,
            specialization: data.specialization,
            status: data.status,
            hire_date: data.hire_date || null,
            notes: data.notes || null,
          })
          .eq('id', instructor.id).select('id').single();

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Moniteur modifié avec succès', "تبدّلت معلومات المعلّم."),
        });
      } else {
        const { error } = await supabase
          .from('instructors')
          .insert({
            first_name: data.first_name,
            last_name: data.last_name,
            phone: data.phone,
            email: data.email || null,
            license_number: data.license_number || null,
            specialization: data.specialization,
            status: data.status,
            hire_date: data.hire_date || null,
            notes: data.notes || null,
          });

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Moniteur ajouté avec succès', "تسجّل المعلّم."),
        });
      }

      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","lesson-resources","upcoming-lessons","lessons"].includes(String(queryKey[0])) });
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
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {instructor?.id ? t.instructors.editInstructor : t.instructors.newInstructor}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="first_name">{t.instructors.firstName} *</Label>
              <Input
                id="first_name"
                {...register('first_name')}
                className={errors.first_name ? 'border-destructive' : ''}
              />
              {errors.first_name && (
                <p className="text-sm text-destructive">{fieldErrorMessage(errors.first_name.message, language)}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="last_name">{t.instructors.lastName} *</Label>
              <Input
                id="last_name"
                {...register('last_name')}
                className={errors.last_name ? 'border-destructive' : ''}
              />
              {errors.last_name && (
                <p className="text-sm text-destructive">{fieldErrorMessage(errors.last_name.message, language)}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">{t.instructors.phone} *</Label>
            <Input
              id="phone"
              {...register('phone')}
              className={errors.phone ? 'border-destructive' : ''}
            />
            {errors.phone && (
              <p className="text-sm text-destructive">{fieldErrorMessage(errors.phone.message, language)}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t.instructors.email}</Label>
            <Input
              id="email"
              type="email"
              {...register('email')}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="license_number">{t.instructors.licenseNumber}</Label>
              <Input id="license_number" {...register('license_number')} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="hire_date">{t.instructors.hireDate}</Label>
              <Input id="hire_date" type="date" {...register('hire_date')} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t.instructors.specialization}</Label>
              <Select
                value={watch('specialization')}
                onValueChange={(value) => setValue('specialization', value)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="A">{localize("Permis A (Moto)", "برمي A (موطور)")}</SelectItem>
                  <SelectItem value="B">{localize("Permis B (Voiture)", "برمي B (كرهبة)")}</SelectItem>
                  <SelectItem value="C">{localize("Permis C (Camion)", "برمي C (كاميون)")}</SelectItem>
                  <SelectItem value="D">{localize("Permis D (Bus)", "برمي D (كار)")}</SelectItem>
                  <SelectItem value="AB">{localize("Permis A & B", "برمي A وB")}</SelectItem>
                  <SelectItem value="E">{localize("Permis E", "برمي E")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t.common.status}</Label>
              <Select
                value={watch('status')}
                onValueChange={(value) => setValue('status', instructorSchema.shape.status.parse(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">{t.instructors.statusAvailable}</SelectItem>
                  <SelectItem value="inactive">{t.instructors.statusInLesson}</SelectItem>
                  <SelectItem value="on_leave">{t.instructors.statusOnLeave}</SelectItem>
                </SelectContent>
              </Select>
            </div>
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
