import { readPages } from '@/lib/readPages';
import { errorMessage, errorCode, fieldErrorMessage } from '@/lib/errors';
import type { Tables } from '@/integrations/supabase/types';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { positiveMoney, schoolDate } from '@/lib/school';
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

const paymentSchema = z.object({
  student_id: z.string().min(1, 'Élève requis'),
  amount: positiveMoney,
  payment_type: z.enum(['cash', 'card', 'bank_transfer', 'check']).default('cash'),
  payment_date: z.string().min(1, 'Date requise'),
  due_on: z.string().optional(),
  paid_on: z.string().optional(),
  refunded_on: z.string().optional(),
  description: z.string().max(500).optional(),
  status: z.enum(['pending', 'completed', 'refunded', 'cancelled']).default('completed'),
  receipt_number: z.string().trim().max(50).optional(),
  notes: z.string().max(1000).optional(),
}).superRefine((data, context) => {
  if (data.status === 'pending' && !data.due_on) context.addIssue({ code: 'custom', path: ['due_on'], message: 'Date d’échéance requise.' });
  if ((data.status === 'completed' || data.status === 'refunded') && !data.paid_on) context.addIssue({ code: 'custom', path: ['paid_on'], message: 'Date d’encaissement requise.' });
  if (data.status === 'refunded' && (!data.refunded_on || data.refunded_on < (data.paid_on || ''))) context.addIssue({ code: 'custom', path: ['refunded_on'], message: 'Le remboursement doit suivre l’encaissement.' });
});

type PaymentFormData = z.infer<typeof paymentSchema>;

interface PaymentFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payment?: Partial<Tables<'payments'>>;
  onSuccess: () => void;
}

export function PaymentForm({ open, onOpenChange, payment, onSuccess }: PaymentFormProps) {
  const { t, text: localize, language } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const inFlight = useRef(false);
  const lastCreate = useRef<{ payload: string; id: string }>();

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<z.input<typeof paymentSchema>, unknown, PaymentFormData>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      student_id: '',
      amount: '',
      payment_type: 'cash',
      payment_date: schoolDate(),
      due_on: schoolDate(),
      paid_on: schoolDate(),
      refunded_on: '',
      description: '',
      status: 'completed',
      receipt_number: '',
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
    if (!open) {
      lastCreate.current = undefined;
      return;
    }
    if (payment) {
      reset({
        student_id: payment.student_id || '',
        amount: payment.amount?.toString() || '',
        payment_type: paymentSchema.shape.payment_type.catch('cash').parse(payment.payment_type),
        payment_date: payment.payment_date || schoolDate(),
        due_on: payment.due_on ?? '',
        paid_on: payment.paid_on ?? (payment.status === 'completed' ? payment.payment_date : schoolDate()),
        refunded_on: payment.refunded_on ?? '',
        description: payment.description || '',
        status: paymentSchema.shape.status.catch('completed').parse(payment.status),
        receipt_number: payment.receipt_number || '',
        notes: payment.notes || '',
      });
    } else {
      reset({
        student_id: '',
        amount: '',
        payment_type: 'cash',
        payment_date: schoolDate(),
        due_on: schoolDate(),
        paid_on: schoolDate(),
        refunded_on: '',
        description: '',
        status: 'completed',
        receipt_number: '',
        notes: '',
      });
    }
  }, [open, payment, reset]);

  const onSubmit = async (data: PaymentFormData) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setIsLoading(true);
    try {
      const insertData = {
        student_id: data.student_id,
        amount: Number(data.amount),
        payment_type: data.payment_type,
        payment_date: data.payment_date,
        due_on: data.due_on || null,
        paid_on: data.status === 'completed' || data.status === 'refunded' ? data.paid_on || null : payment?.paid_on ?? null,
        refunded_on: data.status === 'refunded' ? data.refunded_on || null : payment?.refunded_on ?? null,
        description: data.description || null,
        status: data.status,
        receipt_number: data.receipt_number || null,
        notes: data.notes || null,
      };

      if (payment?.id) {
        const { error } = await supabase
          .from('payments')
          .update(insertData)
          .eq('id', payment.id).select('id').single();

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Paiement modifié avec succès', "تبدّل الخلاص."),
        });
      } else {
        const payload = JSON.stringify(insertData);
        if (lastCreate.current?.payload !== payload) {
          lastCreate.current = { payload, id: crypto.randomUUID() };
        }
        // A retry after a lost response can use the same primary key without updating a recorded payment.
        const { error } = await supabase
          .from('payments')
          .upsert({ ...insertData, id: lastCreate.current.id }, { onConflict: 'id', ignoreDuplicates: true });

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Paiement enregistré avec succès', "تسجّل الخلاص."),
        });
      }

      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics","student-history"].includes(String(queryKey[0])) });
      onSuccess();
      onOpenChange(false);
    } catch (error: unknown) {
      toast({
        title: t.common.error,
        description: errorCode(error) === "23505" ? localize("Ce numéro de reçu est déjà utilisé.", "نومرو الوصل هذا مستعمل من قبل.") : errorMessage(error, language),
        variant: 'destructive',
      });
    } finally {
      inFlight.current = false;
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={nextOpen => { if (!inFlight.current) onOpenChange(nextOpen); }}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {payment?.id ? t.payments.editPayment : t.payments.newPayment}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {choicesError && <p role="alert" className="text-sm text-destructive">{localize("La liste des élèves est indisponible.", "قائمة التلامذة ما تحمّلتش.")}</p>}
          <div className="space-y-2">
            <Label>{t.payments.student} *</Label>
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

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="amount">{t.payments.amount} {localize("(TND) *", "(دينار) *")}</Label>
              <Input
                id="amount"
                type="number"
                step="0.001"
                {...register('amount')}
                className={errors.amount ? 'border-destructive' : ''}
              />
              {errors.amount && (
                <p className="text-sm text-destructive">{fieldErrorMessage(errors.amount.message, language)}</p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="payment_date">{localize("Date d’enregistrement *", "تاريخ تسجيل الخلاص *")}</Label>
              <Input
                id="payment_date"
                type="date"
                {...register('payment_date')}
                className={errors.payment_date ? 'border-destructive' : ''}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>{t.payments.paymentType}</Label>
              <Select
                value={watch('payment_type')}
                onValueChange={(value) => setValue('payment_type', paymentSchema.shape.payment_type.parse(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{t.payments.cash}</SelectItem>
                  <SelectItem value="card">{t.payments.card}</SelectItem>
                  <SelectItem value="bank_transfer">{t.payments.bankTransfer}</SelectItem>
                  <SelectItem value="check">{t.payments.check}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>{t.common.status}</Label>
              <Select
                value={watch('status')}
                onValueChange={(value) => setValue('status', paymentSchema.shape.status.parse(value))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="completed">{t.payments.completed}</SelectItem>
                  <SelectItem value="pending">{t.payments.pending}</SelectItem>
                  <SelectItem value="refunded">{t.payments.refunded}</SelectItem>
                  <SelectItem value="cancelled">{t.payments.cancelled}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="due_on">{localize("Échéance", "آخر نهار للخلاص")}</Label>
              <Input id="due_on" type="date" {...register("due_on")} />
              {errors.due_on && <p role="alert" className="text-sm text-destructive">{fieldErrorMessage(errors.due_on.message, language)}</p>}
            </div>
            {["completed", "refunded"].includes(watch("status")) && <div className="space-y-2">
              <Label htmlFor="paid_on">{localize("Encaissement", "نهار اللي وصل فيه الخلاص")}</Label>
              <Input id="paid_on" type="date" {...register("paid_on")} />
              {errors.paid_on && <p role="alert" className="text-sm text-destructive">{fieldErrorMessage(errors.paid_on.message, language)}</p>}
            </div>}
            {watch("status") === "refunded" && <div className="space-y-2">
              <Label htmlFor="refunded_on">{localize("Remboursement", "نهار ترجيع الفلوس")}</Label>
              <Input id="refunded_on" type="date" {...register("refunded_on")} />
              {errors.refunded_on && <p role="alert" className="text-sm text-destructive">{fieldErrorMessage(errors.refunded_on.message, language)}</p>}
            </div>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">{t.payments.description}</Label>
            <Input id="description" {...register('description')} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="receipt_number">{t.payments.receiptNumber}</Label>
            <Input id="receipt_number" {...register('receipt_number')} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t.common.notes}</Label>
            <Textarea id="notes" {...register('notes')} rows={3} />
          </div>

          <div className="flex gap-3 justify-end pt-4">
            <Button type="button" variant="outline" disabled={isLoading} onClick={() => onOpenChange(false)}>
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
