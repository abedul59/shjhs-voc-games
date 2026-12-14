create or replace function public.set_vocabulary_reviewer_password(p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_password is null or char_length(btrim(p_password)) < 8 or octet_length(p_password) > 72 then
    raise exception 'Invalid password';
  end if;
  insert into public.vocabulary_reviewer_secret (id, password_hash)
  values (true, crypt(p_password, gen_salt('bf', 10)))
  on conflict (id) do update set password_hash = excluded.password_hash;
end $$;
revoke all on function public.set_vocabulary_reviewer_password(text) from public, anon, authenticated;
grant execute on function public.set_vocabulary_reviewer_password(text) to service_role;
