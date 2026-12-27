create table antrean (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null default (now() at time zone 'Asia/Jakarta')::date,
  nomor int not null,
  nama text not null check (char_length(nama) between 1 and 40),
  status text not null default 'menunggu'
    check (status in ('menunggu','dipanggil','selesai','dilewati')),
  unique (tanggal, nomor)
);
create table pemilik (user_id uuid primary key references auth.users on delete cascade);

alter table antrean enable row level security;
alter table pemilik enable row level security;
grant select, update on antrean to authenticated;
grant select on pemilik to authenticated;

create policy "lihat diri" on pemilik for select to authenticated using (user_id = auth.uid());
create policy "pemilik baca" on antrean for select to authenticated
  using (exists (select 1 from pemilik where user_id = auth.uid()));
create policy "pemilik ubah" on antrean for update to authenticated
  using (exists (select 1 from pemilik where user_id = auth.uid()));

create function ambil_nomor(p_nama text) returns uuid
language plpgsql security definer set search_path = public as $$
declare hari date := (now() at time zone 'Asia/Jakarta')::date; hasil uuid;
begin
  perform pg_advisory_xact_lock(hashtext('antrean-' || hari));
  if (select count(*) from antrean where tanggal = hari and status = 'menunggu') >= 30 then
    raise exception 'Antrean penuh, coba lagi nanti.';
  end if;
  if exists (select 1 from antrean where tanggal = hari and status in ('menunggu','dipanggil')
             and lower(nama) = lower(trim(p_nama))) then
    raise exception 'Nama itu sudah ada di antrean.';
  end if;
  insert into antrean (tanggal, nomor, nama)
  select hari, coalesce(max(nomor), 0) + 1, trim(p_nama) from antrean where tanggal = hari
  returning id into hasil;
  return hasil;
end $$;

create function status_antrean(p_id uuid default null) returns json
language sql security definer set search_path = public as $$
  with h as (select * from antrean where tanggal = (now() at time zone 'Asia/Jakarta')::date),
       s as (select * from h where id = p_id)
  select json_build_object(
    'dipanggil', (select nomor from h where status = 'dipanggil' limit 1),
    'menunggu', (select count(*) from h where status = 'menunggu'),
    'nomor', (select nomor from s),
    'status', (select status from s),
    'di_depan', (select count(*) from h, s where h.status = 'menunggu' and h.nomor < s.nomor))
$$;

create function panggil_berikutnya() returns void
language plpgsql security invoker set search_path = public as $$
declare hari date := (now() at time zone 'Asia/Jakarta')::date;
begin
  perform pg_advisory_xact_lock(hashtext('panggil-' || hari));
  update antrean set status = 'selesai' where tanggal = hari and status = 'dipanggil';
  update antrean set status = 'dipanggil' where id =
    (select id from antrean where tanggal = hari and status = 'menunggu' order by nomor limit 1);
end $$;

grant execute on function ambil_nomor(text), status_antrean(uuid) to anon, authenticated;
grant execute on function panggil_berikutnya() to authenticated;
alter publication supabase_realtime add table antrean;