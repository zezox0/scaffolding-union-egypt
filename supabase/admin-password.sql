-- غيّر الإيميل وكلمة السر في السطرين دول بس، وبعدين Run
-- الإيميل لازم يكون موجود في Authentication > Users
do $$
declare
  v_email text := 'اكتب-الإيميل-هنا';
  v_pass  text := 'اكتب-كلمة-السر-هنا';
  v_id uuid;
begin
  if length(v_pass) < 10 or v_pass like 'اكتب%' then raise exception 'اكتب كلمة سر جديدة، 10 حروف على الأقل'; end if;
  update auth.users set encrypted_password = extensions.crypt(v_pass, extensions.gen_salt('bf')), updated_at = now()
   where lower(email) = lower(v_email) returning id into v_id;
  if v_id is null then raise exception 'الإيميل ده مش موجود في Authentication > Users'; end if;
  insert into public.admins (user_id) values (v_id) on conflict do nothing;
end $$;
