create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nama_apoteker text not null default '',
  nama_instansi text not null default '',
  alamat_instansi text not null default '',
  telepon_instansi text not null default '',
  nomor_sipa text not null default '',
  email text not null default '',
  peran text not null default 'apoteker' check (peran in ('apoteker', 'admin')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists nama_instansi text not null default '';
alter table public.profiles add column if not exists alamat_instansi text not null default '';
alter table public.profiles add column if not exists telepon_instansi text not null default '';
alter table public.profiles add column if not exists nomor_sipa text not null default '';

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nama_apoteker, nama_instansi, email, peran)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'nama_apoteker',
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    coalesce(new.raw_user_meta_data ->> 'nama_instansi', ''),
    coalesce(new.email, ''),
    'apoteker'
  )
  on conflict (id) do update
    set email = excluded.email,
        nama_apoteker = case
          when public.profiles.nama_apoteker = '' then excluded.nama_apoteker
          else public.profiles.nama_apoteker
        end,
        nama_instansi = case
          when public.profiles.nama_instansi = '' then excluded.nama_instansi
          else public.profiles.nama_instansi
        end,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table if not exists public.faskes (
  id text primary key,
  nama text not null,
  kode_faskes text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.obat (
  id text primary key,
  nama text not null,
  dosis text not null,
  bentuk text not null,
  aktif boolean not null default true,
  audio_id_url text,
  audio_jv_url text,
  audio_su_url text,
  audio_mad_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.obat add column if not exists audio_id_url text;
alter table public.obat add column if not exists audio_jv_url text;
alter table public.obat add column if not exists audio_su_url text;
alter table public.obat add column if not exists audio_mad_url text;
alter table public.obat add column if not exists updated_at timestamptz not null default now();

create table if not exists public.aturan_pakai (
  id text primary key,
  teks_id text not null,
  teks_jv text not null,
  teks_su text not null,
  teks_mad text not null,
  frekuensi text not null,
  waktu_makan text not null check (waktu_makan in ('sebelum', 'sesudah', 'saat')),
  catatan text not null default '',
  aktif boolean not null default true,
  audio_id_url text,
  audio_jv_url text,
  audio_su_url text,
  audio_mad_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.aturan_pakai add column if not exists catatan text not null default '';
alter table public.aturan_pakai add column if not exists aktif boolean not null default true;
alter table public.aturan_pakai add column if not exists audio_id_url text;
alter table public.aturan_pakai add column if not exists audio_jv_url text;
alter table public.aturan_pakai add column if not exists audio_su_url text;
alter table public.aturan_pakai add column if not exists audio_mad_url text;
alter table public.aturan_pakai add column if not exists updated_at timestamptz not null default now();

create or replace function public.normalize_instansi_key(raw_nama text)
returns text
language sql
immutable
as $$
  select regexp_replace(lower(trim(coalesce(raw_nama, ''))), '\s+', ' ', 'g');
$$;

create or replace function public.current_user_instansi_key()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select public.normalize_instansi_key(p.nama_instansi)
  from public.profiles p
  where p.id = auth.uid()
  limit 1;
$$;

create table if not exists public.pasien (
  id uuid primary key default gen_random_uuid(),
  instansi_key text not null,
  nama_instansi text not null default '',
  nama_lengkap text not null,
  nama_panggilan text not null default '',
  nik text not null check (nik ~ '^\d{16}$'),
  no_rm text not null,
  tanggal_lahir date,
  jenis_kelamin text not null default '' check (jenis_kelamin in ('L', 'P', '')),
  telepon text not null default '',
  alamat text not null default '',
  riwayat_alergi text not null default '',
  catatan_medis text not null default '',
  dibuat_oleh uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (instansi_key, no_rm)
);

create index if not exists idx_pasien_instansi_created on public.pasien(instansi_key, created_at desc);
create index if not exists idx_pasien_instansi_norm on public.pasien(instansi_key, no_rm);

create table if not exists public.etiket (
  token text primary key default encode(gen_random_bytes(16), 'hex'),
  faskes_id text not null references public.faskes(id),
  obat_id text not null references public.obat(id),
  aturan_id text not null references public.aturan_pakai(id),
  bahasa text not null check (bahasa in ('id', 'jv', 'su', 'mad')),
  verified_by_pharmacist boolean not null check (verified_by_pharmacist = true),
  verified_at timestamptz not null default now(),
  dibuat_oleh uuid not null default auth.uid(),
  pasien_id uuid references public.pasien(id) on delete set null,
  nama_panggilan_publik text,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.etiket add column if not exists pasien_id uuid references public.pasien(id) on delete set null;
alter table public.etiket add column if not exists nama_panggilan_publik text;
alter table public.etiket drop constraint if exists etiket_bahasa_check;
alter table public.etiket add constraint etiket_bahasa_check check (bahasa in ('id', 'jv', 'su', 'mad'));

create index if not exists idx_etiket_dibuat_oleh on public.etiket(dibuat_oleh, created_at desc);
create index if not exists idx_etiket_pasien_id on public.etiket(pasien_id) where pasien_id is not null;
create index if not exists idx_etiket_aktif on public.etiket(aktif) where aktif = true;

create table if not exists public.notifikasi (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  judul text not null,
  pesan text not null,
  kategori text not null default 'sistem' check (kategori in ('obat', 'aturan', 'etiket', 'profil', 'pengaturan', 'sistem')),
  dibaca boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifikasi_user_created on public.notifikasi(user_id, created_at desc);

alter table public.profiles enable row level security;
alter table public.faskes enable row level security;
alter table public.obat enable row level security;
alter table public.aturan_pakai enable row level security;
alter table public.pasien enable row level security;
alter table public.etiket enable row level security;
alter table public.notifikasi enable row level security;

drop policy if exists "Apoteker baca profil sendiri" on public.profiles;
create policy "Apoteker baca profil sendiri"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "Apoteker insert profil sendiri" on public.profiles;
create policy "Apoteker insert profil sendiri"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "Apoteker update profil sendiri" on public.profiles;
create policy "Apoteker update profil sendiri"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

drop policy if exists "Apoteker baca notifikasi sendiri" on public.notifikasi;
create policy "Apoteker baca notifikasi sendiri"
  on public.notifikasi for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Apoteker tambah notifikasi sendiri" on public.notifikasi;
create policy "Apoteker tambah notifikasi sendiri"
  on public.notifikasi for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Apoteker update notifikasi sendiri" on public.notifikasi;
create policy "Apoteker update notifikasi sendiri"
  on public.notifikasi for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Apoteker hapus notifikasi sendiri" on public.notifikasi;
create policy "Apoteker hapus notifikasi sendiri"
  on public.notifikasi for delete
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Publik baca faskes" on public.faskes;
create policy "Publik baca faskes"
  on public.faskes for select
  to anon, authenticated
  using (true);

drop policy if exists "Publik baca obat aktif" on public.obat;
create policy "Publik baca obat aktif"
  on public.obat for select
  to anon
  using (aktif = true);

drop policy if exists "Apoteker baca semua obat" on public.obat;
create policy "Apoteker baca semua obat"
  on public.obat for select
  to authenticated
  using (true);

drop policy if exists "Apoteker tambah obat" on public.obat;
create policy "Apoteker tambah obat"
  on public.obat for insert
  to authenticated
  with check (true);

drop policy if exists "Apoteker update obat" on public.obat;
create policy "Apoteker update obat"
  on public.obat for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Apoteker hapus obat" on public.obat;
create policy "Apoteker hapus obat"
  on public.obat for delete
  to authenticated
  using (true);

drop policy if exists "Publik baca aturan_pakai" on public.aturan_pakai;
create policy "Publik baca aturan_pakai"
  on public.aturan_pakai for select
  to anon
  using (aktif = true);

drop policy if exists "Apoteker baca semua aturan_pakai" on public.aturan_pakai;
create policy "Apoteker baca semua aturan_pakai"
  on public.aturan_pakai for select
  to authenticated
  using (true);

drop policy if exists "Apoteker tambah aturan_pakai" on public.aturan_pakai;
create policy "Apoteker tambah aturan_pakai"
  on public.aturan_pakai for insert
  to authenticated
  with check (true);

drop policy if exists "Apoteker update aturan_pakai" on public.aturan_pakai;
create policy "Apoteker update aturan_pakai"
  on public.aturan_pakai for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Apoteker hapus aturan_pakai" on public.aturan_pakai;
create policy "Apoteker hapus aturan_pakai"
  on public.aturan_pakai for delete
  to authenticated
  using (true);

drop policy if exists "Apoteker baca pasien seinstansi" on public.pasien;
create policy "Apoteker baca pasien seinstansi"
  on public.pasien for select
  to authenticated
  using (
    instansi_key <> ''
    and instansi_key = public.current_user_instansi_key()
  );

drop policy if exists "Apoteker tambah pasien seinstansi" on public.pasien;
create policy "Apoteker tambah pasien seinstansi"
  on public.pasien for insert
  to authenticated
  with check (
    instansi_key <> ''
    and instansi_key = public.current_user_instansi_key()
    and dibuat_oleh = auth.uid()
  );

drop policy if exists "Apoteker update pasien seinstansi" on public.pasien;
create policy "Apoteker update pasien seinstansi"
  on public.pasien for update
  to authenticated
  using (
    instansi_key <> ''
    and instansi_key = public.current_user_instansi_key()
  )
  with check (
    instansi_key <> ''
    and instansi_key = public.current_user_instansi_key()
  );

drop policy if exists "Apoteker hapus pasien seinstansi" on public.pasien;
create policy "Apoteker hapus pasien seinstansi"
  on public.pasien for delete
  to authenticated
  using (
    instansi_key <> ''
    and instansi_key = public.current_user_instansi_key()
  );

drop policy if exists "Publik baca etiket aktif terverifikasi" on public.etiket;
create policy "Publik baca etiket aktif terverifikasi"
  on public.etiket for select
  to anon, authenticated
  using (aktif = true and verified_by_pharmacist = true);

drop policy if exists "Apoteker baca etiket sendiri" on public.etiket;
create policy "Apoteker baca etiket sendiri"
  on public.etiket for select
  to authenticated
  using (
    dibuat_oleh = auth.uid()
    or (
      pasien_id is not null
      and exists (
        select 1 from public.pasien p
        where p.id = public.etiket.pasien_id
          and p.instansi_key = public.current_user_instansi_key()
      )
    )
  );

drop policy if exists "Apoteker buat etiket terverifikasi" on public.etiket;
create policy "Apoteker buat etiket terverifikasi"
  on public.etiket for insert
  to authenticated
  with check (
    dibuat_oleh = auth.uid()
    and verified_by_pharmacist = true
    and aktif = true
    and (
      pasien_id is null
      or exists (
        select 1 from public.pasien p
        where p.id = public.etiket.pasien_id
          and p.instansi_key = public.current_user_instansi_key()
      )
    )
  );

drop policy if exists "Apoteker update etiket sendiri" on public.etiket;
create policy "Apoteker update etiket sendiri"
  on public.etiket for update
  to authenticated
  using (
    dibuat_oleh = auth.uid()
    or (
      pasien_id is not null
      and exists (
        select 1 from public.pasien p
        where p.id = public.etiket.pasien_id
          and p.instansi_key = public.current_user_instansi_key()
      )
    )
  )
  with check (
    verified_by_pharmacist = true
    and (
      dibuat_oleh = auth.uid()
      or (
        pasien_id is not null
        and exists (
          select 1 from public.pasien p
          where p.id = public.etiket.pasien_id
            and p.instansi_key = public.current_user_instansi_key()
        )
      )
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio', 'audio', true, 5242880, array['audio/mpeg', 'audio/mp3'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,
      allowed_mime_types = array['audio/mpeg', 'audio/mp3'];

drop policy if exists "Publik baca audio MP3" on storage.objects;
create policy "Publik baca audio MP3"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'audio');

drop policy if exists "Apoteker unggah audio MP3" on storage.objects;
create policy "Apoteker unggah audio MP3"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] in ('id', 'jv', 'su', 'mad')
  );

drop policy if exists "Apoteker perbarui audio MP3" on storage.objects;
create policy "Apoteker perbarui audio MP3"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] in ('id', 'jv', 'su', 'mad')
  )
  with check (
    bucket_id = 'audio'
    and (storage.foldername(name))[1] in ('id', 'jv', 'su', 'mad')
  );

do $$
declare
  v_id_type text;
begin
  select data_type
    into v_id_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'faskes'
    and column_name = 'id';

  if v_id_type = 'uuid' then
    if not exists (select 1 from public.faskes) then
      insert into public.faskes (id, nama, kode_faskes)
      values (gen_random_uuid(), 'Fasilitas Kesehatan SuaraEtiket', 'SE-01')
      on conflict do nothing;
    end if;
  else
    insert into public.faskes (id, nama, kode_faskes)
    values ('FSK-01', 'Fasilitas Kesehatan SuaraEtiket', 'SE-01')
    on conflict do nothing;
  end if;
end $$;

update public.faskes
set nama = 'Fasilitas Kesehatan SuaraEtiket',
    kode_faskes = case
      when exists (
        select 1 from public.faskes f2
        where f2.kode_faskes = 'SE-01' and f2.id <> public.faskes.id
      ) then kode_faskes
      else 'SE-01'
    end
where nama ilike '%Janti%' or nama ilike '%BREXIT%';

create or replace function public.ensure_faskes_for_instansi(p_nama_instansi text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text;
  v_key text;
  v_id_type text;
  v_has_updated_at boolean;
  v_kode text;
begin
  v_clean := regexp_replace(trim(coalesce(p_nama_instansi, '')), '\s+', ' ', 'g');
  if v_clean = '' then
    return;
  end if;

  v_key := lower(v_clean);

  if exists (
    select 1
    from public.faskes f
    where regexp_replace(lower(trim(f.nama)), '\s+', ' ', 'g') = v_key
  ) then
    return;
  end if;

  select data_type
    into v_id_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'faskes'
    and column_name = 'id';

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'faskes'
      and column_name = 'updated_at'
  ) into v_has_updated_at;

  v_kode := 'SE-' || upper(substr(md5(v_key), 1, 6));
  if exists (select 1 from public.faskes where kode_faskes = v_kode) then
    v_kode := 'SE-' || upper(substr(md5(v_key || clock_timestamp()::text), 1, 8));
  end if;

  if v_id_type = 'uuid' then
    if v_has_updated_at then
      insert into public.faskes (id, nama, kode_faskes, updated_at)
      values (gen_random_uuid(), v_clean, v_kode, now())
      on conflict do nothing;
    else
      insert into public.faskes (id, nama, kode_faskes)
      values (gen_random_uuid(), v_clean, v_kode)
      on conflict do nothing;
    end if;
  else
    if v_has_updated_at then
      insert into public.faskes (id, nama, kode_faskes, updated_at)
      values ('FSK-' || upper(substr(md5(v_key), 1, 8)), v_clean, v_kode, now())
      on conflict do nothing;
    else
      insert into public.faskes (id, nama, kode_faskes)
      values ('FSK-' || upper(substr(md5(v_key), 1, 8)), v_clean, v_kode)
      on conflict do nothing;
    end if;
  end if;
end;
$$;

create or replace function public.sync_profile_instansi_to_faskes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.ensure_faskes_for_instansi(new.nama_instansi);
  return new;
end;
$$;

drop trigger if exists on_profile_sync_faskes on public.profiles;
create trigger on_profile_sync_faskes
  after insert or update of nama_instansi on public.profiles
  for each row execute function public.sync_profile_instansi_to_faskes();

do $$
declare
  v_row record;
begin
  for v_row in
    select distinct regexp_replace(trim(nama_instansi), '\s+', ' ', 'g') as nama_bersih
    from public.profiles
    where trim(coalesce(nama_instansi, '')) <> ''
    order by nama_bersih
  loop
    perform public.ensure_faskes_for_instansi(v_row.nama_bersih);
  end loop;
end $$;

insert into public.obat (id, nama, dosis, bentuk, aktif) values
  ('01', 'Parasetamol', '500 mg', 'Tablet', true),
  ('02', 'Amoksisilin', '500 mg', 'Kapsul', true),
  ('03', 'Antasida DOEN', '200 mg', 'Tablet kunyah', true),
  ('04', 'Ibuprofen', '400 mg', 'Tablet', true),
  ('05', 'Cetirizine', '10 mg', 'Tablet', true),
  ('06', 'Omeprazole', '20 mg', 'Kapsul', true),
  ('07', 'Ambroxol', '30 mg', 'Tablet', true),
  ('08', 'Amlodipine', '5 mg', 'Tablet', true),
  ('09', 'Captopril', '25 mg', 'Tablet', true),
  ('10', 'Metformin', '500 mg', 'Tablet', true),
  ('11', 'Glimepiride', '2 mg', 'Tablet', true),
  ('12', 'Simvastatin', '20 mg', 'Tablet', true),
  ('13', 'Furosemide', '40 mg', 'Tablet', true),
  ('14', 'Salbutamol', '4 mg', 'Tablet', true),
  ('15', 'Allopurinol', '100 mg', 'Tablet', true)
on conflict (id) do nothing;

do $$
declare
  v_freq_type text;
  v_con record;
begin
  select data_type
    into v_freq_type
  from information_schema.columns
  where table_schema = 'public'
    and table_name = 'aturan_pakai'
    and column_name = 'frekuensi';

  if v_freq_type in ('integer', 'smallint', 'bigint', 'numeric') then
    for v_con in
      select c.conname
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
      where n.nspname = 'public'
        and t.relname = 'aturan_pakai'
        and c.contype = 'c'
        and pg_get_constraintdef(c.oid) ilike '%frekuensi%'
    loop
      execute format('alter table public.aturan_pakai drop constraint if exists %I', v_con.conname);
    end loop;

    alter table public.aturan_pakai
      alter column frekuensi drop default;

    alter table public.aturan_pakai
      alter column frekuensi type text
      using case
        when frekuensi::text ~ '^\d+$' then frekuensi::text || 'x1'
        else frekuensi::text
      end;
  end if;
end $$;

insert into public.aturan_pakai (id, teks_id, teks_jv, teks_su, teks_mad, frekuensi, waktu_makan, catatan, aktif) values
  (
    'A1',
    'Diminum 3 kali sehari 1 tablet (pagi, siang, malam) sesudah makan.',
    'Dipun unjuk kaping tiga sedinten setunggal tablet (enjang, siyang, ndalu) sak sampunipun dhahar.',
    'Diinum tilu kali sadinten hiji tablet (enjing, siang, wengi) saatos tuang.',
    'E enom tello kale saare settong tablet (laggu, seyang, malem) mare ngakan.',
    '3x1',
    'sesudah',
    '',
    true
  ),
  (
    'A2',
    'Diminum 2 kali sehari 1 kapsul (pagi dan malam) sesudah makan. Wajib dihabiskan.',
    'Dipun unjuk kaping kalih sedinten setunggal kapsul (enjang kaliyan ndalu) sak sampunipun dhahar. Kedah dipun telasaken.',
    'Diinum dua kali sadinten hiji kapsul (enjing sareng wengi) saatos tuang. Kedah diseepkeun.',
    'E enom dhuwa kale saare settong kapsul (laggu ban malem) mare ngakan. Kodhu epaabissagi.',
    '2x1',
    'sesudah',
    'Wajib dihabiskan.',
    true
  ),
  (
    'A3',
    'Diminum 3 kali sehari 1 tablet (pagi, siang, malam) sebelum makan.',
    'Dipun unjuk kaping tiga sedinten setunggal tablet (enjang, siyang, ndalu) saderengipun dhahar.',
    'Diinum tilu kali sadinten hiji tablet (enjing, siang, wengi) sateuacan tuang.',
    'E enom tello kale saare settong tablet (laggu, seyang, malem) sabelunna ngakan.',
    '3x1',
    'sebelum',
    '',
    true
  ),
  (
    'A4',
    'Diminum 1 kali sehari 1 tablet pada malam hari sesudah makan.',
    'Dipun unjuk kaping setunggal sedinten setunggal tablet wanci ndalu sak sampunipun dhahar.',
    'Diinum sakali sadinten hiji tablet waktos wengi saatos tuang.',
    'E enom settong kale saare settong tablet e bakto malem mare ngakan.',
    '1x1',
    'sesudah',
    '',
    true
  )
on conflict (id) do nothing;

create table if not exists public.laporan (
  id text primary key,
  nama_pengirim text not null,
  nama_instansi text not null default '',
  kontak text not null,
  topik text not null,
  pesan text not null,
  status text not null default 'baru' check (status in ('baru', 'dalam_penanganan', 'selesai')),
  catatan_admin text,
  created_at timestamptz not null default now()
);

create table if not exists public.maintenance (
  id text primary key,
  laporan_id text,
  laporan_pengirim text,
  judul text not null,
  deskripsi text not null,
  status text not null default 'belum_dilakukan' check (status in ('belum_dilakukan', 'sedang_diproses', 'selesai')),
  solusi text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.laporan enable row level security;
alter table public.maintenance enable row level security;

drop policy if exists "Siapapun dapat mengirim laporan" on public.laporan;
create policy "Siapapun dapat mengirim laporan"
  on public.laporan for insert
  with check (true);

drop policy if exists "Semua dapat membaca laporan" on public.laporan;
create policy "Semua dapat membaca laporan"
  on public.laporan for select
  using (true);

drop policy if exists "Semua dapat memperbarui laporan" on public.laporan;
create policy "Semua dapat memperbarui laporan"
  on public.laporan for update
  using (true);

drop policy if exists "Semua dapat menghapus laporan" on public.laporan;
create policy "Semua dapat menghapus laporan"
  on public.laporan for delete
  using (true);

drop policy if exists "Akses penuh tabel pemeliharaan sistem" on public.maintenance;
create policy "Akses penuh tabel pemeliharaan sistem"
  on public.maintenance for all
  using (true)
  with check (true);
