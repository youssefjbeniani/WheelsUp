import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { maxStudentDocumentBytes, uploadStudentDocument } from '@/lib/storage-upload';
import { resumableUploadUrl } from '@/lib/storage-upload-url';

const fixture = vi.hoisted(() => ({
  upload: vi.fn(),
  session: vi.fn(),
  start: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: { from: () => ({ upload: fixture.upload }) },
    auth: { getSession: fixture.session },
  },
}));

vi.mock('tus-js-client', () => ({
  Upload: class {
    constructor(private file: File, private options: { onSuccess: () => void }) {}
    start() {
      fixture.start(this.file, this.options);
      this.options.onSuccess();
    }
  },
}));

const size = 6 * 1024 * 1024;
const path = 'fixture-student/document.pdf';
const pdf = (length: number) => new File([new Uint8Array(length)], 'fixture.pdf', { type: 'application/pdf' });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://fixture123.supabase.co');
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_fixture');
  fixture.upload.mockResolvedValue({ error: null });
  fixture.session.mockResolvedValue({ data: { session: { access_token: 'test-session' } }, error: null });
});

afterEach(() => vi.unstubAllEnvs());

it('keeps small uploads on standard Storage and blocks files above 8 MiB before any upload', async () => {
  const file = pdf(size);
  await uploadStudentDocument(path, file);
  expect(fixture.upload).toHaveBeenCalledWith(path, file, { contentType: 'application/pdf', cacheControl: '0' });
  await expect(uploadStudentDocument(path, pdf(maxStudentDocumentBytes + 1))).rejects.toThrow('Invalid document size');
  expect(fixture.upload).toHaveBeenCalledTimes(1);
  expect(fixture.session).not.toHaveBeenCalled();
});

it('uses authenticated resumable Storage for larger uploads, without persisting an upload token', async () => {
  const file = pdf(size + 1);
  await uploadStudentDocument(path, file);
  expect(fixture.upload).not.toHaveBeenCalled();
  expect(fixture.start).toHaveBeenCalledWith(file, expect.objectContaining({
    endpoint: 'https://fixture123.storage.supabase.co/storage/v1/upload/resumable',
    headers: { Authorization: 'Bearer test-session', apikey: 'sb_publishable_fixture' },
    chunkSize: size,
    storeFingerprintForResuming: false,
    metadata: { objectName: path, bucketName: 'student-documents', contentType: 'application/pdf', cacheControl: '0' },
  }));
  expect(resumableUploadUrl('http://127.0.0.1:54321')).toBe('http://127.0.0.1:54321/storage/v1/upload/resumable');
});
