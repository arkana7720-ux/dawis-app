export interface WargaLike {
  nama: string;
  hubungan?: string | null;
  jenis_kelamin?: string | null;
  tanggal_lahir?: string | null;
}

const BULAN_ID: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, jun: 6,
  jul: 7, agu: 8, agt: 8, sep: 9, okt: 10, nov: 11, des: 12,
};

export function parseTanggalLahir(raw?: string | null): string {
  if (!raw) return "";
  const s = String(raw).trim();
  if (!s) return "";
  if (/^\d{4}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2})[-/\s]([A-Za-z]+)[-/\s](\d{4})$/);
  if (m) {
    const d = parseInt(m[1], 10);
    const mon = BULAN_ID[m[2].slice(0, 3).toLowerCase()];
    if (mon && d >= 1 && d <= 31) {
      return `${m[3]}-${String(mon).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
  }
  const m2 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m2) return `${m2[1]}-${m2[2].padStart(2, "0")}-${m2[3].padStart(2, "0")}`;
  return s;
}

export function hitungUsia(ttl?: string | null): number | null {
  if (!ttl) return null;
  const s = String(ttl).trim();
  if (/^\d{4}$/.test(s)) return new Date().getFullYear() - parseInt(s, 10);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const lahir = new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
  const now = new Date();
  let usia = now.getFullYear() - lahir.getFullYear();
  const before =
    now.getMonth() < lahir.getMonth() ||
    (now.getMonth() === lahir.getMonth() && now.getDate() < lahir.getDate());
  if (before) usia--;
  return usia >= 0 && usia < 130 ? usia : null;
}

export function kategoriUsia(usia: number | null): string {
  if (usia === null) return "";
  if (usia <= 4) return "0-4";
  if (usia <= 9) return "5-9";
  if (usia <= 14) return "10-14";
  if (usia <= 19) return "15-19";
  if (usia <= 24) return "20-24";
  if (usia <= 29) return "25-29";
  if (usia <= 34) return "30-34";
  if (usia <= 39) return "35-39";
  if (usia <= 44) return "40-44";
  if (usia <= 49) return "45-49";
  if (usia <= 54) return "50-54";
  if (usia <= 59) return "55-59";
  if (usia <= 64) return "60-64";
  return "65+";
}

export function kategori(usia: number | null): string {
  if (usia === null) return "";
  if (usia < 5) return "Balita";
  if (usia < 10) return "Anak";
  if (usia < 19) return "Remaja";
  if (usia < 60) return "Dewasa";
  return "Lansia";
}

export function isWUS(w: WargaLike, usia: number | null): boolean {
  return (
    (w.jenis_kelamin || "").toUpperCase() === "P" &&
    usia !== null &&
    usia >= 15 &&
    usia <= 49
  );
}

export function isMarried(w: WargaLike): boolean {
  const h = (w.hubungan || "").toLowerCase();
  return h.includes("istri") || h.includes("suami");
}

export function isPUS(w: WargaLike, usia: number | null): boolean {
  return isWUS(w, usia) && isMarried(w);
}

export interface WargaPasanganLike {
  id: number;
  keluarga_id: number | null;
  nama: string;
  hubungan?: string | null;
  jenis_kelamin?: string | null;
  usia?: number | null;
  status_warga?: string | null;
}

export interface KkPerluDicek<T extends WargaPasanganLike> {
  keluarga_id: number;
  kepala: T | null;
  anggota: T[];
}

export interface HasilPasangan<T extends WargaPasanganLike> {
  /** Warga yang sudah menikah (pasangan tercatat dalam satu KK). */
  menikah: T[];
  /** id warga -> pasangannya. */
  pasanganDari: Map<number, T>;
  /** Daftar pasangan yang terbentuk (satu entri = satu pasangan). */
  pasangan: Array<[T, T]>;
  /** KK yang belum punya pasangan tercatat, jadi belum dihitung menikah. */
  perluDicek: Array<KkPerluDicek<T>>;
}

/** Hubungan yang menandakan seseorang adalah suami/istri dalam KK-nya. */
export function isHubunganPasangan(hubungan?: string | null): boolean {
  const h = (hubungan || "").trim().toLowerCase();
  return h === "istri" || h === "suami" || h === "krt/istri" || h === "krt/suami";
}

export function isKepalaKeluarga(hubungan?: string | null): boolean {
  return (hubungan || "").trim().toUpperCase().startsWith("KRT");
}

/**
 * Menghitung warga yang sudah menikah dari pasangan suami-istri yang tercatat
 * dalam satu KK. Sengaja **tanpa batas usia**, supaya pasangan lansia yang
 * tidak lagi masuk PUS/WUS tetap terhitung.
 *
 * Satu sumber perhitungan dipakai oleh angka card dashboard dan daftar detail,
 * agar keduanya tidak pernah berbeda.
 */
export function hitungPasangan<T extends WargaPasanganLike>(
  warga: T[]
): HasilPasangan<T> {
  const perKk = new Map<number, T[]>();
  for (const w of warga) {
    if (w.keluarga_id === null || w.keluarga_id === undefined) continue;
    const list = perKk.get(w.keluarga_id);
    if (list) list.push(w);
    else perKk.set(w.keluarga_id, [w]);
  }

  const menikah: T[] = [];
  const pasanganDari = new Map<number, T>();
  const pasangan: Array<[T, T]> = [];
  const perluDicek: Array<KkPerluDicek<T>> = [];

  for (const [keluarga_id, list] of perKk) {
    const kepala = list.find((w) => isKepalaKeluarga(w.hubungan)) ?? null;
    const pendamping = list.filter(
      (w) => isHubunganPasangan(w.hubungan) && w.id !== kepala?.id
    );

    // Pasangan hanya diakui kalau dua orang tercatat: kepala keluarga dan
    // suami/istri. KRT yang ditandai "KRT/Suami" atau "KRT/Istri" tanpa
    // pasangan tetap masuk daftar "perlu dicek", bukan dihitung menikah.
    const anggotaMenikah =
      kepala && pendamping.length > 0 ? [kepala, ...pendamping] : [];

    if (anggotaMenikah.length === 0) {
      perluDicek.push({ keluarga_id, kepala, anggota: list });
      continue;
    }

    menikah.push(...anggotaMenikah);

    if (anggotaMenikah.length === 2) {
      // Kasus normal: satu kepala keluarga + satu suami/istri.
      pasangan.push([anggotaMenikah[0], anggotaMenikah[1]]);
      pasanganDari.set(anggotaMenikah[0].id, anggotaMenikah[1]);
      pasanganDari.set(anggotaMenikah[1].id, anggotaMenikah[0]);
    } else {
      // Data tidak lazim (mis. lebih dari satu pasangan): pasangkan
      // laki-laki dengan perempuan sebanyak mungkin.
      const laki = anggotaMenikah.filter(
        (w) => (w.jenis_kelamin || "").toUpperCase() === "L"
      );
      const perempuan = anggotaMenikah.filter(
        (w) => (w.jenis_kelamin || "").toUpperCase() === "P"
      );
      const jumlah = Math.min(laki.length, perempuan.length);
      for (let i = 0; i < jumlah; i++) {
        pasangan.push([laki[i], perempuan[i]]);
        pasanganDari.set(laki[i].id, perempuan[i]);
        pasanganDari.set(perempuan[i].id, laki[i]);
      }
    }
  }

  return { menikah, pasanganDari, pasangan, perluDicek };
}

export const KATEGORI_USIA_LIST = [
  "0-4", "5-9", "10-14", "15-19", "20-24", "25-29", "30-34",
  "35-39", "40-44", "45-49", "50-54", "55-59", "60-64", "65+",
];

export const KATEGORI_LIST = ["Balita", "Anak", "Remaja", "Dewasa", "Lansia"];

export const KATEGORI_USIA_BARU_LIST: Array<{
  range: string;
  nama: string;
  min: number;
  max: number | null;
}> = [
  { range: "0-5", nama: "Balita", min: 0, max: 5 },
  { range: "6-9", nama: "Anak", min: 6, max: 9 },
  { range: "10-24", nama: "Remaja", min: 10, max: 24 },
  { range: "25-59", nama: "Dewasa", min: 25, max: 59 },
  { range: "60+", nama: "Lansia", min: 60, max: null },
];

export function kategoriUsiaBaru(usia: number | null): string {
  if (usia === null) return "";
  const k = KATEGORI_USIA_BARU_LIST.find(
    (x) => usia >= x.min && (x.max === null || usia <= x.max),
  );
  return k ? k.range : "";
}

export function labelKategoriUsiaBaru(usia: number | null): string {
  if (usia === null) return "";
  const k = KATEGORI_USIA_BARU_LIST.find(
    (x) => usia >= x.min && (x.max === null || usia <= x.max),
  );
  return k ? `${k.range} · ${k.nama}` : "";
}

/**
 * Skema kategori ketiga: tahap kehidupan (Bayi → Lansia).
 * Dipakai berdampingan dengan kategori lama dan kategori baru.
 */
export const KATEGORI_USIA_FUNGSIONAL_LIST: Array<{
  range: string;
  nama: string;
  /** Batas atas (tahun, eksklusif). null = tanpa batas. */
  maxTahun: number | null;
}> = [
  { range: "0-2", nama: "Bayi", maxTahun: 2 },
  { range: "2-5", nama: "Balita", maxTahun: 6 },
  { range: "6-14", nama: "Anak", maxTahun: 15 },
  { range: "15-64", nama: "Produktif", maxTahun: 65 },
  { range: "65+", nama: "Lansia", maxTahun: null },
];

/**
 * Tanggal lahir → Date. Tahun saja dianggap 1 Januari.
 */
function tanggalLahirDate(ttl?: string | null): Date | null {
  const s = parseTanggalLahir(ttl);
  if (!s) return null;
  if (/^\d{4}$/.test(s)) return new Date(parseInt(s, 10), 0, 1);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10));
}

function tambahTahun(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setFullYear(x.getFullYear() + n);
  return x;
}

/**
 * Skema kategori ketiga berbasis ulang tahun (presisi hari), bukan angka tahun.
 * Jadi anak yang baru berusia 2 tahun lebih 1 hari sudah masuk Balita.
 */
export function kategoriUsiaFungsional(ttl?: string | null): string {
  const lahir = tanggalLahirDate(ttl);
  if (!lahir) return "";
  const now = new Date();
  const hariIni = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const k = KATEGORI_USIA_FUNGSIONAL_LIST.find(
    (x) => x.maxTahun === null || hariIni < tambahTahun(lahir, x.maxTahun),
  );
  return k ? k.range : "";
}

export function labelKategoriUsiaFungsional(ttl?: string | null): string {
  const range = kategoriUsiaFungsional(ttl);
  if (!range) return "";
  const k = KATEGORI_USIA_FUNGSIONAL_LIST.find((x) => x.range === range);
  return k ? `${k.range} · ${k.nama}` : "";
}

export const PENDIDIKAN_LIST: Array<{
  range: string;
  nama: string;
  min: number;
  max: number | null;
}> = [
  { range: "0-3", nama: "Belum Sekolah", min: 0, max: 3 },
  { range: "4-6", nama: "Paud/TK", min: 4, max: 6 },
  { range: "7-12", nama: "SD", min: 7, max: 12 },
  { range: "13-15", nama: "SMP", min: 13, max: 15 },
  { range: "16-18", nama: "SMA", min: 16, max: 18 },
  { range: "19-22", nama: "S1", min: 19, max: 22 },
  { range: "23+", nama: "Lainnya", min: 23, max: null },
];

export function pendidikanUsia(usia: number | null): string {
  if (usia === null) return "";
  const k = PENDIDIKAN_LIST.find(
    (x) => usia >= x.min && (x.max === null || usia <= x.max),
  );
  return k ? k.range : "";
}

export function labelPendidikan(usia: number | null): string {
  if (usia === null) return "";
  const k = PENDIDIKAN_LIST.find(
    (x) => usia >= x.min && (x.max === null || usia <= x.max),
  );
  return k ? `${k.range} · ${k.nama}` : "";
}

export const HUBUNGAN_LIST = [
  "KRT", "KRT/Ayah", "KRT/Ibu", "KRT/Suami", "KRT/Istri",
  "Ayah", "Ibu", "Suami", "Istri", "Anak", "Anak Perempuan",
  "Cucu", "Menantu", "Mertua", "Saudara", "Famili Lain", "Lainnya",
];

export const STATUS_KB_LIST = [
  "", "Pil", "Suntik", "IUD", "Implan", "Kondom", "MOW", "MOP", "TIAL", "Lainnya",
];

/**
 * Jenis pekerjaan (opsional, tapi disarankan diisi).
 * Urutan mengikuti yang paling sering muncul di lingkungan Dawis.
 */
export const PEKERJAAN_LIST = [
  "Tidak Bekerja",
  "Ibu Rumah Tangga",
  "Pelajar/Mahasiswa",
  "PNS/TNI/Polri",
  "Karyawan Swasta",
  "Karyawan BUMN/BUMD",
  "Wiraswasta",
  "Pedagang",
  "Petani/Pekebun",
  "Peternak",
  "Nelayan",
  "Pekerja Harian Lepas",
  "Sopir",
  "Pensiun",
  "Lainnya",
];

export const STATUS_WARGA_LIST = ["aktif", "pindah", "meninggal"];

export const RISIKO_KEHAMILAN_LIST = ["normal", "tinggi"];

export function formatTanggal(ttl?: string | null): string {
  if (!ttl) return "-";
  const m = String(ttl).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return String(ttl);
  const bulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  return `${parseInt(m[3], 10)}-${bulan[parseInt(m[2], 10) - 1]}-${m[1]}`;
}

/**
 * Validasi data inti warga. Dipakai bersama oleh form (client) dan API (server)
 * supaya aturannya tidak pernah berbeda.
 */
export function validasiWarga(v: {
  nama?: string | null;
  jenis_kelamin?: string | null;
  tanggal_lahir?: string | null;
}): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!(v.nama || "").trim()) {
    errors.nama = "Nama lengkap wajib diisi.";
  }

  const jk = (v.jenis_kelamin || "").toUpperCase();
  if (!jk) {
    errors.jenis_kelamin = "Pilih laki-laki atau perempuan.";
  } else if (jk !== "L" && jk !== "P") {
    errors.jenis_kelamin = "Jenis kelamin tidak valid.";
  }

  const tgl = parseTanggalLahir(v.tanggal_lahir);
  const tahunIni = new Date().getFullYear();
  if (!tgl) {
    errors.tanggal_lahir = "Tanggal lahir wajib diisi — boleh hanya tahunnya.";
  } else if (/^\d{4}$/.test(tgl)) {
    const tahun = parseInt(tgl, 10);
    if (tahun < 1900 || tahun > tahunIni) {
      errors.tanggal_lahir = `Tahun lahir harus antara 1900 dan ${tahunIni}.`;
    }
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(tgl)) {
    const [y, m, d] = tgl.split("-").map((x) => parseInt(x, 10));
    const cek = new Date(y, m - 1, d);
    const valid =
      cek.getFullYear() === y && cek.getMonth() === m - 1 && cek.getDate() === d;
    if (!valid || y < 1900 || y > tahunIni) {
      errors.tanggal_lahir = "Tanggal lahir tidak valid.";
    }
  } else {
    errors.tanggal_lahir = "Format tanggal lahir tidak dikenali.";
  }

  return errors;
}
