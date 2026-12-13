import { errorMessage, fieldErrorMessage } from '@/lib/errors';
import { expenseCategories } from '@/lib/expense-categories';
import type { Tables } from '@/integrations/supabase/types';
import { useQueryClient } from '@tanstack/react-query';
import { positiveMoney, schoolDate } from '@/lib/school';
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

const expenseSchema = z.object({
  category: z.string().min(1, 'Catégorie requise'),
  amount: positiveMoney,
  expense_date: z.string().min(1, 'Date requise'),
  description: z.string().max(500).optional(),
  notes: z.string().max(1000).optional(),
});

type ExpenseFormData = z.infer<typeof expenseSchema>;

interface ExpenseFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expense?: Partial<Tables<'expenses'>>;
  onSuccess: () => void;
}

export function ExpenseForm({ open, onOpenChange, expense, onSuccess }: ExpenseFormProps) {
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
  } = useForm<ExpenseFormData>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      category: 'other',
      amount: '',
      expense_date: schoolDate(),
      description: '',
      notes: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    if (expense) {
      reset({
        category: expense.category || 'other',
        amount: expense.amount?.toString() || '',
        expense_date: expense.expense_date || schoolDate(),
        description: expense.description || '',
        notes: expense.notes || '',
      });
    } else {
      reset({
        category: 'other',
        amount: '',
        expense_date: schoolDate(),
        description: '',
        notes: '',
      });
    }
  }, [open, expense, reset]);

  const onSubmit = async (data: ExpenseFormData) => {
    setIsLoading(true);
    try {
      const insertData = {
        category: data.category,
        amount: Number(data.amount),
        expense_date: data.expense_date,
        description: data.description || null,
        notes: data.notes || null,
      };

      if (expense?.id) {
        const { error } = await supabase
          .from('expenses')
          .update(insertData)
          .eq('id', expense.id).select('id').single();

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Dépense modifiée avec succès', "تبدّل المصروف."),
        });
      } else {
        const { error } = await supabase
          .from('expenses')
          .insert(insertData);

        if (error) throw error;

        toast({
          title: t.common.success,
          description: localize('Dépense ajoutée avec succès', "تسجّل المصروف."),
        });
      }

      void queryClient.invalidateQueries({ predicate: ({ queryKey }) => ["dashboard-stats","analytics"].includes(String(queryKey[0])) });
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
      <DialogContent className="sm:max-w-[450px]">
        <DialogHeader>
          <DialogTitle>
            {expense?.id ? localize('Modifier la dépense', "بدّل المصروف") : localize('Nouvelle dépense', "مصروف جديد")}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="expense-category">{localize("Catégorie *", "صنف المصروف *")}</Label>
            <Select
              value={watch('category')}
              onValueChange={(value) => setValue('category', value)}
            >
              <SelectTrigger id="expense-category">
                <SelectValue placeholder={localize("Sélectionner une catégorie", "اختار صنف")} />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(expenseCategories).map(([value, { label, tn, icon: Icon }]) => (
                  <SelectItem key={value} value={value}>
                    <span className="inline-flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {localize(label, tn)}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.category && (
              <p className="text-sm text-destructive">{fieldErrorMessage(errors.category.message, language)}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="amount">{localize("Montant (TND) *", "المبلغ بالدينار *")}</Label>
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
              <Label htmlFor="expense_date">{localize("Date *", "التاريخ *")}</Label>
              <Input
                id="expense_date"
                type="date"
                {...register('expense_date')}
                className={errors.expense_date ? 'border-destructive' : ''}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="description">{localize("Description", "وصف المصروف")}</Label>
            <Input
              id="description"
              {...register('description')}
              placeholder={localize("Ex: Facture électricité Janvier", "مثال: فاتورة الضوّ متاع جانفي")}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t.common.notes}</Label>
            <Textarea id="notes" {...register('notes')} rows={2} />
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
