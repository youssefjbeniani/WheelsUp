import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DeleteConfirmDialog } from '@/components/DeleteConfirmDialog';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { readPages } from '@/lib/readPages';
import { errorMessage } from '@/lib/errors';
import { maxStudentDocumentBytes, studentDocumentBucket, uploadStudentDocument } from '@/lib/storage-upload';

const bucket = supabase.storage.from(studentDocumentBucket);
const acceptedTypes = ['application/pdf', 'image/jpeg', 'image/png'];
const displayName = (name: string) => name.slice(37);

export function StudentDocuments({ studentId }: { studentId: string }) {
  const { t, language } = useLanguage();
  const fr = language === 'fr';
  const queryClient = useQueryClient();
  const queryKey = ['student-documents', studentId];
  const { data: documents, isPending, isError, refetch } = useQuery({
    queryKey,
    queryFn: () => readPages((from, to) => bucket.list(studentId, {
      limit: to - from + 1, offset: from, sortBy: { column: 'name', order: 'asc' },
    })),
  });
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setError(errorMessage(error, language));
    } finally {
      setBusy(false);
    }
  };

  const upload = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || busy) return;
    const inputForm = event.currentTarget;
    if (!acceptedTypes.includes(file.type) || file.size === 0 || file.size > maxStudentDocumentBytes) {
      setError(fr ? 'Sélectionnez un PDF, JPEG ou PNG de 8 Mo maximum.' : 'اختار PDF ولا JPEG ولا PNG حتى لـ8 ميغا.');
      return;
    }
    void run(async () => {
      const safeName = file.name.normalize('NFKD').replace(/[^A-Za-z0-9._-]/g, '_').slice(-100) || 'document';
      await uploadStudentDocument(studentId + '/' + crypto.randomUUID() + '_' + safeName, file);
      setFile(null);
      inputForm.reset();
      await queryClient.invalidateQueries({ queryKey });
    });
  };

  const download = (name: string) => run(async () => {
    const { data, error } = await bucket.download(studentId + '/' + name);
    if (error) throw error;
    const url = URL.createObjectURL(data);
    const link = document.createElement('a');
    link.href = url;
    link.download = displayName(name);
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const remove = () => run(async () => {
    if (!pendingDelete) return;
    const { error } = await bucket.remove([studentId + '/' + pendingDelete]);
    if (error) throw error;
    setPendingDelete(null);
    await queryClient.invalidateQueries({ queryKey });
  });

  return (
    <div className="space-y-4">
      <form onSubmit={upload} className="space-y-2 rounded-lg border p-3">
        <Label htmlFor="student-document">{fr ? 'Ajouter un document' : 'زيد وثيقة'}</Label>
        <Input id="student-document" type="file" accept={acceptedTypes.join(',')} onChange={event => setFile(event.target.files?.[0] ?? null)} />
        <p className="text-xs text-muted-foreground"><bdi>PDF, JPEG, PNG</bdi> · {fr ? '8 Mo' : '8 ميڨا'}</p>
        <Button type="submit" disabled={!file || busy}>{t.common.save}</Button>
      </form>
      {isPending && <p role="status">{t.common.loading}</p>}
      {isError && <p role="alert">{fr ? 'Documents indisponibles.' : 'الوثائق ما تحمّلتش.'} <Button variant="link" onClick={() => void refetch()}>{fr ? 'Réessayer' : 'عاود جرّب'}</Button></p>}
      {error && <p className="text-destructive" role="alert">{error}</p>}
      {documents?.length === 0 && <p>{fr ? 'Aucun document' : 'ما فماش وثائق'}</p>}
      {documents && <ul className="space-y-1">
        {documents.map(item => (
          <li key={item.name} className="flex items-center gap-2 rounded border p-2">
            <span className="flex-1 break-all text-sm">{displayName(item.name)}</span>
            <Button type="button" variant="ghost" size="icon" aria-label={fr ? 'Télécharger' : 'حمّل'} disabled={busy} onClick={() => void download(item.name)}><Download className="size-4" /></Button>
            <Button type="button" variant="ghost" size="icon" aria-label={t.common.delete} disabled={busy} onClick={() => setPendingDelete(item.name)}><Trash2 className="size-4" /></Button>
          </li>
        ))}
      </ul>}
      <DeleteConfirmDialog open={pendingDelete !== null} onOpenChange={open => { if (!open) setPendingDelete(null); }} onConfirm={remove} />
    </div>
  );
}
