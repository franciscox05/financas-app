-- A política de leitura das fotografias deixava qualquer pessoa pedir a lista de ficheiros do bucket
-- `avatars`, com a pasta (o id) de cada utilizador. O bucket é público: cada fotografia continua a abrir
-- pelo seu endereço, que não passa por esta política. Só o dono precisa de listar e substituir a sua.

begin;

drop policy if exists "avatars_public_read" on storage.objects;
drop policy if exists "avatars_owner_read" on storage.objects;
create policy "avatars_owner_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
