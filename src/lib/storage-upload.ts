import { supabase } from '@/integrations/supabase/client';
import { resumableUploadUrl } from './storage-upload-url';

export const studentDocumentBucket = 'student-documents';
export const maxStudentDocumentBytes = 8 * 1024 * 1024;
const resumableThreshold = 6 * 1024 * 1024;

export async function uploadStudentDocument(path: string, file: File): Promise<void> {
  if (file.size === 0 || file.size > maxStudentDocumentBytes) throw new Error('Invalid document size');
  if (file.size <= resumableThreshold) {
    const { error } = await supabase.storage.from(studentDocumentBucket).upload(path, file, {
      contentType: file.type, cacheControl: '0',
    });
    if (error) throw error;
    return;
  }

  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!session) throw new Error('Upload requires a session');
  const { Upload } = await import('tus-js-client');
  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: resumableUploadUrl(import.meta.env.VITE_SUPABASE_URL),
      retryDelays: [0, 1000, 3000, 5000],
      chunkSize: resumableThreshold,
      storeFingerprintForResuming: false,
      headers: {
        Authorization: 'Bearer ' + session.access_token,
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      metadata: {
        bucketName: studentDocumentBucket,
        objectName: path,
        contentType: file.type,
        cacheControl: '0',
      },
      onSuccess: () => resolve(),
      onError: reject,
    });
    upload.start();
  });
}
