import { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/hooks/use-toast';
import { errorMessage } from '@/lib/errors';
import { allowsAssistantAction } from '@/lib/assistant-app';
import type { AssistantAppAction, AssistantForm } from '@/lib/assistant-app';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StudentForm } from '@/components/forms/StudentForm';
import { InstructorForm } from '@/components/forms/InstructorForm';
import { VehicleForm } from '@/components/forms/VehicleForm';
import { LessonForm } from '@/components/forms/LessonForm';
import { ExamForm } from '@/components/forms/ExamForm';
import { PaymentForm } from '@/components/forms/PaymentForm';
import { ExpenseForm } from '@/components/forms/ExpenseForm';

type Task = Exclude<AssistantAppAction, { kind: 'open' }>;
type RecordTask = Extract<Task, { kind: 'record' }>;

async function applyAssistantRecordAction({ area, operation, id }: RecordTask, isAdmin: boolean) {
  if (!allowsAssistantAction(area, operation, isAdmin)) throw new Error('Action non autorisée.');

  if (area === 'leads' && operation === 'convert') {
    const { error } = await supabase.rpc('convert_enrollment', { p_lead_id: id });
    if (error) throw error;
    return;
  }
  if (area === 'leads' && (operation === 'contact' || operation === 'archive')) {
    const { error } = await supabase.from('leads').update({ status: operation === 'contact' ? 'contacted' : 'archived' })
      .eq('id', id).select('id').single();
    if (error) throw error;
    return;
  }
  if (operation === 'archive' && (area === 'students' || area === 'instructors' || area === 'vehicles')) {
    const { error } = await supabase.from(area).update({ status: area === 'vehicles' ? 'out_of_service' : 'inactive' })
      .eq('id', id).select('id').single();
    if (error) throw error;
    return;
  }
  if (area === 'payments' && operation === 'remove') {
    const { error } = await supabase.from('payments').update({ status: 'cancelled' })
      .eq('id', id).eq('status', 'pending').select('id').single();
    if (error) throw error;
    return;
  }
  if (operation === 'remove' && (area === 'lessons' || area === 'exams' || area === 'expenses' || area === 'leads')) {
    const { error } = await supabase.from(area).delete().eq('id', id).select('id').single();
    if (error) throw error;
    return;
  }
  throw new Error('Action indisponible.');
}

function RecordForm({ task, close, saved }: { task: AssistantForm; close: () => void; saved: () => void }) {
  const { t, language } = useLanguage();
  const { data: record, isError, isPending } = useQuery({
    queryKey: ['assistant-form', task.area, task.id],
    enabled: Boolean(task.id),
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from(task.area).select('*').eq('id', task.id!).abortSignal(signal).single();
      if (error) throw error;
      return data;
    },
  });
  const reviewed = useMemo(() => task.id && record
    ? { ...record, ...Object.fromEntries(Object.entries(task.record ?? {}).filter(([, value]) => value !== undefined)) }
    : task.record, [record, task.id, task.record]);
  if (task.id && (isPending || isError)) {
    return <Dialog open onOpenChange={open => { if (!open) close(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{language === 'tn' ? 'ملف السجل' : 'Fiche de l’enregistrement'}</DialogTitle>
          <DialogDescription role={isError ? 'alert' : 'status'}>
            {isError ? (language === 'tn' ? 'السجل ما تحمّلش.' : 'Impossible de charger cet enregistrement.') : t.common.loading}
          </DialogDescription>
        </DialogHeader>
      </DialogContent>
    </Dialog>;
  }
  const props = { open: true, onOpenChange: (open: boolean) => { if (!open) close(); }, onSuccess: saved };
  // The table for this fresh row comes from the same discriminated action as the form.
  switch (task.area) {
    case 'students': return <StudentForm {...props} student={reviewed as typeof task.record} />;
    case 'instructors': return <InstructorForm {...props} instructor={reviewed as typeof task.record} />;
    case 'vehicles': return <VehicleForm {...props} vehicle={reviewed as typeof task.record} />;
    case 'lessons': return <LessonForm {...props} lesson={reviewed as typeof task.record} />;
    case 'exams': return <ExamForm {...props} exam={reviewed as typeof task.record} />;
    case 'payments': return <PaymentForm {...props} payment={reviewed as typeof task.record} />;
    case 'expenses': return <ExpenseForm {...props} expense={reviewed as typeof task.record} />;
  }
}

export default function AssistantActionDialog({
  task, isAdmin, label, close, saved,
}: {
  task: Task;
  isAdmin: boolean;
  label: string;
  close: () => void;
  saved: () => void;
}) {
  const { t, language } = useLanguage();
  const { isDark, toggleDarkMode } = useTheme();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const permitted = task.kind === 'theme' || allowsAssistantAction(task.area,
    task.kind === 'record' ? task.operation : task.id ? 'edit' : 'create', isAdmin);

  if (task.kind === 'form' && permitted) return <RecordForm task={task} close={close} saved={saved} />;
  const confirm = async () => {
    if (inFlight.current || !permitted || task.kind === 'form') return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      if (task.kind === 'record') {
        await applyAssistantRecordAction(task, isAdmin);
        void queryClient.invalidateQueries({ predicate: ({ queryKey }) =>
          [task.area, 'dashboard-stats', 'analytics', 'student-history', 'student-record',
            'recent-students', 'upcoming-lessons', 'lesson-resources', 'vehicle-alerts', 'students'].includes(String(queryKey[0])) });
        toast({ title: t.common.success });
      } else if (task.dark !== isDark) {
        toggleDarkMode();
      }
      saved();
    } catch (error) {
      setError(errorMessage(error, language));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const destructive = task.kind === 'record' && (task.operation === 'remove' || task.operation === 'archive');
  const permanent = task.kind === 'record' && task.operation === 'remove' && task.area !== 'payments';
  return <Dialog open onOpenChange={open => { if (!open && !inFlight.current) close(); }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>
          {!permitted ? (language === 'tn' ? 'العملية هاذي موش مسموحة للحساب.' : 'Votre compte ne peut pas effectuer cette action.')
            : task.kind === 'record' ? task.recordLabel : (language === 'tn' ? 'يتبدّل المظهر في جهازك.' : 'Cette préférence s’applique sur cet appareil.')}
        </DialogDescription>
      </DialogHeader>
      {permitted && permanent && <p className="text-sm text-muted-foreground">
        {language === 'tn' ? 'العملية هاذي تفسخ السجل نهائيّا.' : 'Cet enregistrement sera supprimé définitivement.'}
      </p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={close} disabled={busy}>{t.common.cancel}</Button>
        <Button onClick={() => void confirm()} variant={destructive ? 'destructive' : 'default'} disabled={busy || !permitted}>
          {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Check aria-hidden className="size-4" />}
          {t.common.confirm}
        </Button>
      </div>
    </DialogContent>
  </Dialog>;
}
