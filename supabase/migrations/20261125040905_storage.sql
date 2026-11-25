-- Private bucket for clothing photos. Objects live at "{user_id}/{item_id}.webp" (and a thumb
-- next to it), served to the owner through short-lived signed URLs.
--
-- 1 MiB per file: an 800px WebP at q0.75 is ~50–150 KB, so this only stops abuse/mistakes.
-- JPEG is allowed as the fallback for browsers that can't encode WebP (Safari).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('closet', 'closet', false, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- The first folder of the object name must be the caller's user id.
create policy "closet: read own photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'closet' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "closet: upload own photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'closet' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Needed for re-uploads (upsert) of an item's photo.
create policy "closet: replace own photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'closet' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'closet' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "closet: delete own photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'closet' and (storage.foldername(name))[1] = (select auth.uid())::text);
