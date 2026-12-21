-- نقابة سقالات مصر: قاعدة البيانات والتخزين
-- الصق الملف كله في Supabase > SQL Editor واضغط Run
-- آمن إنه يتشغل أكتر من مرة: مش بيمسح أي أعضاء أو صور

create extension if not exists pgcrypto;

-- ===== الجداول =====
create table if not exists public.members (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 5 and 120),
  nid          text not null check (nid ~ '^[23][0-9]{13}$'),
  gov          text not null check (gov in ('القاهرة','الجيزة','الإسكندرية','القليوبية','الشرقية','الدقهلية','الغربية','المنوفية','البحيرة','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح','شمال سيناء','جنوب سيناء')),
  phone        text not null check (phone ~ '^01[0125][0-9]{8}$'),
  job          text not null check (char_length(job) between 2 and 80),
  photo_path   text not null,
  id_card_path text not null,
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  card_no      integer unique,
  reason       text,
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);

-- نفس الرقم القومي ما يتسجلش مرتين إلا لو الطلب القديم اترفض
create unique index if not exists members_nid_active on public.members (nid) where status <> 'rejected';
create index if not exists members_status on public.members (status);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- صلاحيات الجداول صريحة (المشاريع الجديدة في Supabase مش بتديها تلقائي)
-- الأدمن بس هو اللي بيعدّي من الـ policies اللي تحت
revoke all on public.members, public.admins from anon;
grant select, update, delete on public.members to authenticated;
grant select on public.admins to authenticated;

alter table public.members enable row level security;
alter table public.admins  enable row level security;

-- ===== الصلاحيات =====
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

drop policy if exists admin_select on public.members;
drop policy if exists admin_update on public.members;
drop policy if exists admin_delete on public.members;
drop policy if exists admins_self  on public.admins;
create policy admin_select on public.members for select to authenticated using (public.is_admin());
create policy admin_update on public.members for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy admin_delete on public.members for delete to authenticated using (public.is_admin());
create policy admins_self  on public.admins  for select to authenticated using (user_id = auth.uid());
-- مفيش أي policy للزوار (anon) على الجدول: ما يقدروش يقروا أو يكتبوا فيه مباشرة.
-- التسجيل والاستعلام بيمروا من الدوال اللي تحت بس.

-- ===== تقديم طلب (للزوار) =====
create or replace function public.submit_application(
  p_name text, p_nid text, p_gov text, p_phone text, p_job text, p_photo text, p_id_card text
) returns text
language plpgsql security definer set search_path = public as $$
begin
  if p_photo !~ '^[0-9a-f-]{36}\.jpg$' or p_id_card !~ '^[0-9a-f-]{36}\.jpg$' then
    raise exception 'bad file name';
  end if;
  if exists (select 1 from public.members where nid = p_nid and status <> 'rejected') then
    return 'duplicate';
  end if;
  insert into public.members (name, nid, gov, phone, job, photo_path, id_card_path)
  values (regexp_replace(trim(p_name), '\s+', ' ', 'g'), p_nid, p_gov, p_phone, trim(p_job), p_photo, p_id_card);
  return 'ok';
end $$;

-- ===== استعلام العضو عن طلبه (لازم الرقم القومي + الموبايل مع بعض) =====
drop function if exists public.check_status(text, text);
create function public.check_status(p_nid text, p_phone text)
returns table (id uuid, name text, gov text, job text, status text, card_no integer, reason text, photo_path text, created_at timestamptz, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.id, m.name, m.gov, m.job, m.status, m.card_no, m.reason, m.photo_path, m.created_at, m.decided_at
  from public.members m
  where m.nid = p_nid and m.phone = p_phone
  order by m.created_at desc
  limit 1;
$$;

-- ===== هل الرقم القومي متسجل؟ (قبل رفع الصور) =====
create or replace function public.nid_taken(p_nid text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.members where nid = p_nid and status <> 'rejected');
$$;

-- ===== التحقق من الكارنيه بالـ QR =====
-- الكود عشوائي (UUID) فمحدش يقدر يخمنه، ومش بيرجّع الرقم القومي ولا الموبايل
create or replace function public.verify_card(p_id uuid)
returns table (name text, gov text, job text, valid boolean, card_no integer, photo_path text, decided_at timestamptz)
language sql stable security definer set search_path = public as $$
  select m.name, m.gov, m.job, m.status = 'approved', m.card_no, m.photo_path, m.decided_at
  from public.members m
  where m.id = p_id and m.card_no is not null;
$$;

-- ===== قرار الأدمن =====
create or replace function public.decide(p_id uuid, p_status text, p_reason text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  if p_status = 'approved' then
    -- قفل عشان قبولين في نفس اللحظة ما ياخدوش نفس الرقم، والرقم ما يضيعش لو القبول فشل
    perform pg_advisory_xact_lock(424242);
    update public.members
       set status = 'approved',
           card_no = coalesce(card_no, (select coalesce(max(card_no), 0) + 1 from public.members)),
           reason = null, decided_at = now()
     where id = p_id;
  elsif p_status = 'rejected' then
    update public.members
       set status = 'rejected', reason = left(p_reason, 300), decided_at = now()
     where id = p_id;
  else
    raise exception 'bad status';
  end if;
end $$;

revoke all on function public.submit_application(text,text,text,text,text,text,text) from public;
revoke all on function public.check_status(text,text) from public;
revoke all on function public.decide(uuid,text,text) from public;
revoke all on function public.is_admin() from public;
revoke all on function public.nid_taken(text) from public;
revoke all on function public.verify_card(uuid) from public;
grant execute on function public.nid_taken(text) to anon, authenticated;
grant execute on function public.verify_card(uuid) to anon, authenticated;
grant execute on function public.submit_application(text,text,text,text,text,text,text) to anon, authenticated;
grant execute on function public.check_status(text,text) to anon, authenticated;
grant execute on function public.decide(uuid,text,text) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ===== تخزين الصور =====
-- photos: الصور الشخصية، أسماء الملفات عشوائية (UUID) وبتظهر على الكارنيه
-- ids: صور البطايق، خاصة، الأدمن بس اللي يشوفها
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('photos', 'photos', true,  2097152, array['image/jpeg']),
  ('ids',    'ids',    false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "union upload" on storage.objects;
drop policy if exists "union admin read ids" on storage.objects;
create policy "union upload" on storage.objects for insert to anon, authenticated
  with check (bucket_id in ('photos','ids') and name ~ '^[0-9a-f-]{36}\.jpg$');
create policy "union admin read ids" on storage.objects for select to authenticated
  using (bucket_id in ('photos','ids') and public.is_admin());
drop policy if exists "union admin delete files" on storage.objects;
create policy "union admin delete files" on storage.objects for delete to authenticated
  using (bucket_id in ('photos','ids') and public.is_admin());

-- يخلي الـ API يشوف الدوال الجديدة على طول
notify pgrst, 'reload schema';
