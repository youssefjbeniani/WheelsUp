export function resumableUploadUrl(projectUrl: string): string {
  const url = new URL('/storage/v1/upload/resumable', projectUrl);
  if (/^[a-z0-9]+\.supabase\.co$/.test(url.hostname)) {
    url.hostname = url.hostname.replace('.supabase.co', '.storage.supabase.co');
  }
  return url.href;
}
