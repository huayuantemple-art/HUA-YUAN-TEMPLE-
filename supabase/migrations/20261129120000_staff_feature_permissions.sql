-- 副人事功能權限:主人事(super_admin)一律全開;副人事(admin)依 staff_permissions
-- 對每個功能為 edit(可以使用) / view(只能瀏覽) / none(不開放)。
-- 帳號管理不在功能清單內,仍只靠 is_super_admin()。
-- 既有副人事回填為 edit,維持套用前的完整權限;之後新建立的副人事沒有列,視為不開放。

create type public.feature_access as enum ('edit', 'view', 'none');

create table public.staff_permissions (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  feature text not null,
  access public.feature_access not null,
  primary key (profile_id, feature),
  constraint staff_permissions_feature_check check (
    feature in (
      'dashboard',
      'announcements',
      'courses',
      'registrations',
      'questions',
      'videos',
      'documents',
      'sutras',
      'site-copy',
      'about',
      'contact'
    )
  )
);

comment on table public.staff_permissions is '副人事各功能權限;無列視為不開放。主人事不讀此表,一律全開。';

alter table public.staff_permissions enable row level security;

revoke all on public.staff_permissions from public, anon;
grant select, insert, update, delete on public.staff_permissions to authenticated;
grant select, insert, update, delete on public.staff_permissions to service_role;

-- 本人只能讀自己的權限(後台選單)。寫入僅主人事,避免副人事自行升權。
create policy "staff read own permissions"
  on public.staff_permissions
  for select
  to authenticated
  using (profile_id = (select auth.uid()));

create policy "super_admin manages staff permissions"
  on public.staff_permissions
  for all
  to authenticated
  using ((select public.is_super_admin()))
  with check ((select public.is_super_admin()));

-- security definer:讀 staff_permissions 時不受該表 RLS 遞迴影響;search_path 固定為空。
-- 只依 auth.uid() 判斷呼叫者本人,不接受他人 id。
create or replace function public.has_feature_access(p_feature text, p_write boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'super_admin'
    ) then true
    when exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
    ) then exists (
      select 1
      from public.staff_permissions sp
      where sp.profile_id = auth.uid()
        and sp.feature = p_feature
        and (
          sp.access = 'edit'
          or (not p_write and sp.access = 'view')
        )
    )
    else false
  end
$$;

create or replace function public.can_read_feature(p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_feature_access(p_feature, false)
$$;

create or replace function public.can_write_feature(p_feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_feature_access(p_feature, true)
$$;

-- Supabase 預設權限會另外 GRANT 給 anon/authenticated,REVOKE PUBLIC 不夠。
-- has_feature_access 只留給函式擁有者(security definer 的 can_* 以擁有者身分呼叫)。
revoke all on function public.has_feature_access(text, boolean) from public, anon, authenticated;
revoke all on function public.can_read_feature(text) from public, anon, authenticated;
revoke all on function public.can_write_feature(text) from public, anon, authenticated;
do $$
begin
  execute format(
    'grant execute on function public.has_feature_access(text, boolean) to %I',
    current_user
  );
end $$;
grant execute on function public.can_read_feature(text) to authenticated;
grant execute on function public.can_write_feature(text) to authenticated;

insert into public.staff_permissions (profile_id, feature, access)
select p.id, f.feature, 'edit'::public.feature_access
from public.profiles p
cross join (
  values
    ('dashboard'),
    ('announcements'),
    ('courses'),
    ('registrations'),
    ('questions'),
    ('videos'),
    ('documents'),
    ('sutras'),
    ('site-copy'),
    ('about'),
    ('contact')
) as f(feature)
where p.role = 'admin'
on conflict (profile_id, feature) do nothing;

-- 內容表:拿掉「凡 admin 即可全寫」的舊政策,改成讀/寫分開。
drop policy if exists "admin full access announcements" on public.announcements;
create policy "admin read announcements"
  on public.announcements
  for select
  to authenticated
  using ((select public.can_read_feature('announcements')));
create policy "admin insert announcements"
  on public.announcements
  for insert
  to authenticated
  with check ((select public.can_write_feature('announcements')));
create policy "admin update announcements"
  on public.announcements
  for update
  to authenticated
  using ((select public.can_write_feature('announcements')))
  with check ((select public.can_write_feature('announcements')));
create policy "admin delete announcements"
  on public.announcements
  for delete
  to authenticated
  using ((select public.can_write_feature('announcements')));

drop policy if exists "admin full access courses" on public.courses;
create policy "admin read courses"
  on public.courses
  for select
  to authenticated
  using ((select public.can_read_feature('courses')));
create policy "admin insert courses"
  on public.courses
  for insert
  to authenticated
  with check ((select public.can_write_feature('courses')));
create policy "admin update courses"
  on public.courses
  for update
  to authenticated
  using ((select public.can_write_feature('courses')))
  with check ((select public.can_write_feature('courses')));
create policy "admin delete courses"
  on public.courses
  for delete
  to authenticated
  using ((select public.can_write_feature('courses')));

drop policy if exists "admin full access videos" on public.videos;
create policy "admin read videos"
  on public.videos
  for select
  to authenticated
  using ((select public.can_read_feature('videos')));
create policy "admin insert videos"
  on public.videos
  for insert
  to authenticated
  with check ((select public.can_write_feature('videos')));
create policy "admin update videos"
  on public.videos
  for update
  to authenticated
  using ((select public.can_write_feature('videos')))
  with check ((select public.can_write_feature('videos')));
create policy "admin delete videos"
  on public.videos
  for delete
  to authenticated
  using ((select public.can_write_feature('videos')));

drop policy if exists "admin full access documents" on public.documents;
create policy "admin read documents"
  on public.documents
  for select
  to authenticated
  using ((select public.can_read_feature('documents')));
create policy "admin insert documents"
  on public.documents
  for insert
  to authenticated
  with check ((select public.can_write_feature('documents')));
create policy "admin update documents"
  on public.documents
  for update
  to authenticated
  using ((select public.can_write_feature('documents')))
  with check ((select public.can_write_feature('documents')));
create policy "admin delete documents"
  on public.documents
  for delete
  to authenticated
  using ((select public.can_write_feature('documents')));

drop policy if exists "admin full access sutras" on public.sutras;
create policy "admin read sutras"
  on public.sutras
  for select
  to authenticated
  using ((select public.can_read_feature('sutras')));
create policy "admin insert sutras"
  on public.sutras
  for insert
  to authenticated
  with check ((select public.can_write_feature('sutras')));
create policy "admin update sutras"
  on public.sutras
  for update
  to authenticated
  using ((select public.can_write_feature('sutras')))
  with check ((select public.can_write_feature('sutras')));
create policy "admin delete sutras"
  on public.sutras
  for delete
  to authenticated
  using ((select public.can_write_feature('sutras')));

-- 網站文案全表;最新公告頁的跑馬燈與 news_marquee 同一列,公告「可以使用」也可寫該 key。
drop policy if exists "admin full access site content" on public.site_content;
create policy "admin read site content"
  on public.site_content
  for select
  to authenticated
  using (
    (select public.can_read_feature('site-copy'))
    or (
      key = 'news_marquee'
      and (select public.can_read_feature('announcements'))
    )
  );
create policy "admin insert site content"
  on public.site_content
  for insert
  to authenticated
  with check (
    (select public.can_write_feature('site-copy'))
    or (
      key = 'news_marquee'
      and (select public.can_write_feature('announcements'))
    )
  );
create policy "admin update site content"
  on public.site_content
  for update
  to authenticated
  using (
    (select public.can_write_feature('site-copy'))
    or (
      key = 'news_marquee'
      and (select public.can_write_feature('announcements'))
    )
  )
  with check (
    (select public.can_write_feature('site-copy'))
    or (
      key = 'news_marquee'
      and (select public.can_write_feature('announcements'))
    )
  );
create policy "admin delete site content"
  on public.site_content
  for delete
  to authenticated
  using ((select public.can_write_feature('site-copy')));

drop policy if exists "admin update about" on public.about;
create policy "admin update about"
  on public.about
  for update
  to authenticated
  using ((select public.can_write_feature('about')))
  with check ((select public.can_write_feature('about')));

drop policy if exists "admin update contact" on public.contact;
create policy "admin update contact"
  on public.contact
  for update
  to authenticated
  using ((select public.can_write_feature('contact')))
  with check ((select public.can_write_feature('contact')));

-- 報名資料維持既有能力:只讀(含匯出),不新增管理端寫入。view 與 edit 都可讀。
drop policy if exists "admin read registrations" on public.registrations;
create policy "admin read registrations"
  on public.registrations
  for select
  to authenticated
  using ((select public.can_read_feature('registrations')));

-- 問題提問:表建立於較早一次誤放路徑的 migration,正式庫已有;匿名 INSERT 政策保留。
do $$
declare
  pol record;
begin
  if to_regclass('public.contact_messages') is null then
    raise notice 'contact_messages 不存在,略過問題提問政策';
    return;
  end if;

  -- 保留匿名 INSERT(polcmd = a)。其餘管理端政策改成依功能權限。
  for pol in
    select pg_policy.polname
    from pg_policy
    join pg_class on pg_class.oid = pg_policy.polrelid
    join pg_namespace on pg_namespace.oid = pg_class.relnamespace
    where pg_namespace.nspname = 'public'
      and pg_class.relname = 'contact_messages'
      and pg_policy.polcmd <> 'a'
  loop
    execute format('drop policy %I on public.contact_messages', pol.polname);
  end loop;

  execute $policy$
    create policy "admin read contact messages"
      on public.contact_messages
      for select
      to authenticated
      using ((select public.can_read_feature('questions')))
  $policy$;

  execute $policy$
    create policy "admin update contact messages"
      on public.contact_messages
      for update
      to authenticated
      using ((select public.can_write_feature('questions')))
      with check ((select public.can_write_feature('questions')))
  $policy$;
end $$;

-- 佛法文檔上傳
drop policy if exists "pdfs_admin_insert" on storage.objects;
drop policy if exists "pdfs_admin_update" on storage.objects;
drop policy if exists "pdfs_admin_delete" on storage.objects;

create policy "pdfs_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pdfs' and (select public.can_write_feature('documents')));

create policy "pdfs_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'pdfs' and (select public.can_write_feature('documents')))
  with check (bucket_id = 'pdfs' and (select public.can_write_feature('documents')));

create policy "pdfs_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pdfs' and (select public.can_write_feature('documents')));

-- 關於我們 / 聯絡與交通的圖片。公開網址仍由 bucket public 提供,不靠這幾條 SELECT。
drop policy if exists "images_admin_read" on storage.objects;
drop policy if exists "images_admin_insert" on storage.objects;
drop policy if exists "images_admin_update" on storage.objects;
drop policy if exists "images_admin_delete" on storage.objects;

create policy "images_admin_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'images'
    and (
      (select public.can_write_feature('about'))
      or (select public.can_write_feature('contact'))
    )
  );

create policy "images_admin_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'images'
    and (
      (select public.can_write_feature('about'))
      or (select public.can_write_feature('contact'))
    )
  );

create policy "images_admin_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'images'
    and (
      (select public.can_write_feature('about'))
      or (select public.can_write_feature('contact'))
    )
  )
  with check (
    bucket_id = 'images'
    and (
      (select public.can_write_feature('about'))
      or (select public.can_write_feature('contact'))
    )
  );

create policy "images_admin_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'images'
    and (
      (select public.can_write_feature('about'))
      or (select public.can_write_feature('contact'))
    )
  );

notify pgrst, 'reload schema';
