-- Requires the regular exam draft migrations. Run as a database administrator.
begin;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.vocabulary_reviewer_secret (
  id boolean primary key default true check (id),
  password_hash text not null
);
alter table public.vocabulary_reviewer_secret enable row level security;
revoke all on public.vocabulary_reviewer_secret from public, anon, authenticated;
create or replace function public.set_vocabulary_reviewer_password(p_password text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_password is null or char_length(btrim(p_password)) < 10 or octet_length(p_password) > 72 then
    raise exception 'Invalid password';
  end if;
  insert into public.vocabulary_reviewer_secret (id, password_hash)
  values (true, crypt(p_password, gen_salt('bf', 10)))
  on conflict (id) do update set password_hash = excluded.password_hash;
end $$;
revoke all on function public.set_vocabulary_reviewer_password(text) from public, anon, authenticated;
grant execute on function public.set_vocabulary_reviewer_password(text) to service_role;

create or replace function public.verify_vocabulary_reviewer_password(p_password text)
returns boolean language sql security definer set search_path = public, extensions as $$
  select case when p_password is not null and octet_length(p_password) <= 72 then
    coalesce((select crypt(p_password, password_hash) = password_hash
    from public.vocabulary_reviewer_secret where id), false)
  else false end;
$$;
revoke all on function public.verify_vocabulary_reviewer_password(text) from public;
grant execute on function public.verify_vocabulary_reviewer_password(text) to anon, authenticated;

create or replace function public.can_access_regular_exam_draft(p_owner text, p_code text)
returns boolean language sql security definer set search_path = public as $$
  select case when p_owner like 'vocabulary-scope-reviewer:%'
    then public.verify_vocabulary_reviewer_password(p_code)
    else p_code is not distinct from to_char(now() at time zone 'Asia/Taipei', 'YYMMDD') end;
$$;
revoke all on function public.can_access_regular_exam_draft(text,text) from public, anon, authenticated;
create or replace function public.list_regular_exam_drafts(p_owner text, p_code text)
returns table (id uuid, name text, updated_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_access_regular_exam_draft(p_owner, p_code) then
    raise exception '驗證失敗';
  end if;
  return query select d.id, d.name, d.updated_at from public.regular_exam_drafts d
    where d.owner_key = p_owner order by d.updated_at desc limit 100;
end $$;

create or replace function public.get_regular_exam_draft(p_id uuid, p_owner text, p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.can_access_regular_exam_draft(p_owner, p_code) then
    raise exception '驗證失敗';
  end if;
  select jsonb_build_object('name', name, 'payload', payload, 'updated_at', updated_at)
    into result from public.regular_exam_drafts where id = p_id and owner_key = p_owner;
  return result;
end $$;

create or replace function public.save_regular_exam_draft(p_id uuid, p_owner text, p_name text, p_payload jsonb, p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare saved_id uuid;
begin
  if not public.can_access_regular_exam_draft(p_owner, p_code) then
    raise exception '驗證失敗';
  end if;
  if length(trim(p_name)) = 0 or length(p_name) > 120 then raise exception '草稿名稱無效'; end if;
  insert into public.regular_exam_drafts (id, owner_key, name, payload, updated_at)
  values (p_id, p_owner, p_name, p_payload, now())
  on conflict (id) do update set name = excluded.name, payload = excluded.payload, updated_at = now()
  where regular_exam_drafts.owner_key = excluded.owner_key
  returning id into saved_id;
  if saved_id is null then raise exception '無權覆寫此草稿'; end if;
  return saved_id;
end $$;

-- 段考草稿刪除與分年級配分範本；在既有專案執行一次。
create or replace function public.delete_regular_exam_draft(p_id uuid, p_owner text, p_code text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.can_access_regular_exam_draft(p_owner, p_code) then raise exception '驗證失敗'; end if;
  delete from public.regular_exam_drafts where id = p_id and owner_key = p_owner;
  return found;
end $$;


commit;
