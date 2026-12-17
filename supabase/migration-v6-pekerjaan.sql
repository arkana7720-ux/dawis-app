-- ============================================================
-- Migrasi v6 — Kolom "pekerjaan" pada data warga
-- ------------------------------------------------------------
-- Opsional (boleh kosong), tapi disarankan diisi.
-- Pilihan baku ada di src/lib/calc.ts -> PEKERJAAN_LIST.
-- Tidak perlu backfill: warga lama otomatis bernilai ''.
-- ============================================================

alter table public.warga
  add column if not exists pekerjaan text not null default '';

comment on column public.warga.pekerjaan is
  'Jenis pekerjaan warga (opsional). Pilihan: lihat PEKERJAAN_LIST di src/lib/calc.ts';
