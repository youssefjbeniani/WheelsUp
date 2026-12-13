insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-documents', 'student-documents', false, 8388608, array['application/pdf', 'image/jpeg', 'image/png']);

create policy "Admins can read student documents"
on storage.objects for select to authenticated
using (bucket_id = 'student-documents' and app_private.has_role((select auth.uid()), 'admin'));

create policy "Admins can add student documents"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'student-documents'
  and app_private.has_role((select auth.uid()), 'admin')
  and array_length(storage.foldername(name), 1) = 1
  and exists (select 1 from public.students where id::text = (storage.foldername(name))[1])
);

create policy "Admins can remove student documents"
on storage.objects for delete to authenticated
using (bucket_id = 'student-documents' and app_private.has_role((select auth.uid()), 'admin'));
