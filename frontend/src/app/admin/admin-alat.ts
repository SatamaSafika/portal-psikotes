// Logika murni dashboard HC: daftar peserta dari teks, skala grafik 22 interval, dan CSV untuk Excel.
import { DAFTAR_TES, LABEL_TES, type JenisTes } from '../core/model';
import type {
  BarisHasil,
  CatatanHc,
  HasilRinciKoran,
  HasilRinciPapi,
  HasilRinciSjt,
  Interval,
  JadwalHariIni,
  KecocokanPapi,
  KetentuanTes,
  NamaDimensiPapi,
  NormaPapi,
  NormaSjt,
  PesertaHasil,
  StatusJadwal,
} from './admin-model';

// ---------- daftar peserta ----------

// Sama sempitnya dengan backend (aman untuk mailto).
const POLA_EMAIL = /^[A-Za-z0-9._+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

/**
 * Satu peserta per baris: "email" atau "email, nama" (pemisah koma, titik koma, atau tab).
 * Baris kosong dilewati. Galat menyebut nomor baris.
 */
export function uraiPeserta(teks: string): { peserta: { email: string; nama: string | null }[]; galat: string[] } {
  const peserta: { email: string; nama: string | null }[] = [];
  const galat: string[] = [];
  const terlihat = new Set<string>();
  teks.split(/\r?\n/).forEach((baris, i) => {
    const b = baris.trim();
    if (!b) return;
    const [emailMentah, ...sisa] = b.split(/[,;\t]/);
    const email = emailMentah.trim().toLowerCase();
    const nama = sisa.join(' ').trim() || null;
    if (!POLA_EMAIL.test(email) || email.length > 150) {
      galat.push(`Baris ${i + 1}: email tidak valid`);
    } else if (terlihat.has(email)) {
      galat.push(`Baris ${i + 1}: email ganda`);
    } else if (nama && nama.length > 100) {
      galat.push(`Baris ${i + 1}: nama maksimal 100 karakter`);
    } else {
      terlihat.add(email);
      peserta.push({ email, nama });
    }
  });
  return { peserta, galat };
}

// ---------- sesi serentak ----------

/** Sama dengan batas backend (keputusan pemilik proyek, 4 November 2026). */
export const KUOTA_MAKS = 1000;

/** Kuota dari isian teks: bilangan bulat 1 sampai KUOTA_MAKS, selain itu null. */
export function uraiKuota(teks: string): number | null {
  const t = teks.trim();
  if (!/^\d{1,4}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= KUOTA_MAKS ? n : null;
}

/** Satu email penerima (huruf kecil), atau null bila tidak valid. */
export function uraiEmail(teks: string): string | null {
  const e = teks.trim().toLowerCase();
  return POLA_EMAIL.test(e) && e.length <= 150 ? e : null;
}

/** Lebar batang "n dari X" dalam persen, 0 sampai 100. */
export function persenKuota(terpakai: number, kuota: number): number {
  if (kuota <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((terpakai / kuota) * 100)));
}

// ---------- hasil per peserta ----------

const normalNama = (nama: string | null): string => (nama ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

function buatPeserta(kunci: string, tes: BarisHasil[], namaSama: boolean): PesertaHasil {
  const a = tes[0];
  const urut = [...tes].sort((x, y) => DAFTAR_TES.indexOf(x.jenis_tes) - DAFTAR_TES.indexOf(y.jenis_tes));
  return {
    kunci,
    nama: a.nama ?? a.email ?? '—',
    email: a.email,
    level: a.level ?? 'OPERATOR',
    departemen: gabungDepartemen(urut),
    sesi_id: a.sesi_id,
    nama_sesi: a.nama_sesi,
    mode: a.mode,
    tanggal: [...new Set(tes.map((t) => t.tanggal))].sort(),
    tes: urut,
    nama_sama: namaSama,
    catatan: catatanTerbaru(tes),
  };
}

/** Isian Departemen satu baris ujian untuk tampilan; "—" bila kosong (baris sebelum B-16). */
export const teksDepartemen = (d: string | null | undefined): string => d?.trim().replace(/\s+/g, ' ') || '—';

/**
 * Departemen diisi peserta per tes (B-16), jadi bisa berbeda antartes. Nilai unik (tanpa membedakan huruf besar/kecil,
 * ejaan pertama menurut urutan baku tes) digabung " / " supaya HC melihat semuanya; "—" bila tidak ada isian.
 */
export function gabungDepartemen(tes: BarisHasil[]): string {
  const unik = new Map<string, string>();
  for (const t of tes) {
    const d = teksDepartemen(t.departemen);
    if (d !== '—' && !unik.has(d.toLowerCase())) unik.set(d.toLowerCase(), d);
  }
  return unik.size > 0 ? [...unik.values()].join(' / ') : '—';
}

/** Catatan HC disimpan ke semua tes satu laporan; ambil yang paling akhir disimpan (format waktu YYYY-MM-DD HH:MM:SS). */
function catatanTerbaru(tes: BarisHasil[]): CatatanHc {
  const terbaru = tes
    .filter((t) => t.catatan_hc_pada)
    .sort((a, b) => (a.catatan_hc_pada! < b.catatan_hc_pada! ? 1 : -1))[0];
  return {
    catatan_hc: terbaru?.catatan_hc ?? null,
    catatan_hc_pada: terbaru?.catatan_hc_pada ?? null,
    catatan_hc_oleh: terbaru?.catatan_hc_oleh ?? null,
  };
}

/**
 * Satu baris per peserta per sesi. Individu dikenali dari email. Serentak dikenali dari nama dan email
 * (email wajib sejak revisi HC 19 November 2026, boleh sama antarpeserta; catatan lama tanpa email hanya dari nama).
 * Bila satu kunci punya dua catatan untuk tes yang sama, mereka bisa dua orang berbeda, jadi tidak digabung supaya
 * hasilnya tidak tercampur di laporan (HC memperbaikinya lewat Ubah nama). Urutan mengikuti urutan baris dari server.
 */
export function kelompokkanPeserta(baris: BarisHasil[]): PesertaHasil[] {
  const per = new Map<string, BarisHasil[]>();
  for (const b of baris) {
    const sesi = b.sesi_id ?? b.nama_sesi;
    const email = (b.email ?? '').toLowerCase();
    const kunci = b.mode === 'KELOMPOK' ? `k|${sesi}|${normalNama(b.nama)}|${email}` : `i|${sesi}|${email}`;
    per.set(kunci, [...(per.get(kunci) ?? []), b]);
  }
  const hasil: PesertaHasil[] = [];
  for (const [kunci, tes] of per) {
    const ganda = new Set(tes.map((t) => t.jenis_tes)).size < tes.length;
    if (ganda) hasil.push(...tes.map((t) => buatPeserta(`${kunci}|${t.ujian_id}`, [t], true)));
    else hasil.push(buatPeserta(kunci, tes, false));
  }
  return hasil;
}

// ---------- tabel hasil (B-11) ----------

/** Label level jabatan (kode dari server). Kode tak dikenal ditampilkan apa adanya. */
export const LABEL_LEVEL: Readonly<Record<string, string>> = {
  OPERATOR: 'Operator',
  FOREMAN: 'Foreman',
  SUPERVISOR: 'Supervisor',
  KOORDINATOR: 'Koordinator',
  MANAGER: 'Manager',
  SENIOR_MANAGER: 'Senior Manager',
};

export const labelLevel = (kode: string): string => LABEL_LEVEL[kode] ?? kode;

/** Satu baris rincian kartu ringkasan: label dan jumlahnya. */
export interface BarisRincian {
  label: string;
  jumlah: number;
}

/** Jumlah per kunci, urut `urutan`; kunci tanpa data tidak ikut, kunci tak dikenal di akhir. */
function rincian(kunci: string[], urutan: readonly string[], label: (k: string) => string): BarisRincian[] {
  const per = new Map<string, number>();
  for (const k of kunci) per.set(k, (per.get(k) ?? 0) + 1);
  const posisi = (k: string): number => (urutan.includes(k) ? urutan.indexOf(k) : urutan.length);
  return [...per].sort(([a], [b]) => posisi(a) - posisi(b)).map(([k, jumlah]) => ({ label: label(k), jumlah }));
}

/** Kartu Peserta: jumlah peserta per level jabatan. Jumlah semua baris = jumlah peserta. */
export const rincianLevel = (daftar: PesertaHasil[]): BarisRincian[] =>
  rincian(daftar.map((p) => p.level), Object.keys(LABEL_LEVEL), labelLevel);

/** Kartu Hasil tes: jumlah hasil per jenis tes. Jumlah semua baris = jumlah hasil. */
export const rincianTes = (daftar: PesertaHasil[]): BarisRincian[] =>
  rincian(daftar.flatMap((p) => p.tes.map((t) => t.jenis_tes)), DAFTAR_TES, (j) => (j === 'KORAN' ? 'Kraepelin' : LABEL_TES[j as JenisTes]));

/**
 * Nada chip skor di dashboard (prototipe v54, STYLE_UI.md "Kategori skor di UI", K-21 D-18): tanpa merah.
 * 1-2 oranye lembut, 3 abu netral, 4 hijau, 5 hijau tua; null = tidak ada nilai. Highlight merah hanya di PDF.
 */
export type NadaSkor = 'rendah' | 'tengah' | 'baik' | 'baik-sekali' | 'kosong';

export function nadaSkor(skor: number | null | undefined): NadaSkor {
  if (skor === null || skor === undefined) return 'kosong';
  if (skor <= 2) return 'rendah';
  if (skor === 3) return 'tengah';
  return skor === 4 ? 'baik' : 'baik-sekali';
}

export const NAMA_ASPEK = ['Ketahanan', 'Kualitas', 'Ketelitian', 'Kestabilan'] as const;
export type NamaAspek = (typeof NAMA_ASPEK)[number];

export interface AspekTampil {
  nama: NamaAspek;
  skor: number | null;
  kategori: string | null;
  /** Keterangan bila skor kosong: belum dihitung ulang (data lama) atau tidak dapat dihitung (K-29). */
  ket: string | null;
}

/** Hasil rinci Kraepelin, hanya untuk baris Koran yang sudah dihitung dengan aturan v3. */
export function rinciKoran(t: BarisHasil): HasilRinciKoran | null {
  const r = t.hasil_rinci;
  return t.jenis_tes === 'KORAN' && r && !('jenis' in r) ? r : null;
}

/** Hasil rinci Papikostik, hanya untuk baris Papikostik yang sudah dihitung. */
export function rinciPapi(t: BarisHasil): HasilRinciPapi | null {
  const r = t.hasil_rinci;
  return t.jenis_tes === 'PAPI' && r && 'jenis' in r && r.jenis === 'PAPI' ? r : null;
}

/** Hasil rinci SJT, hanya untuk baris SJT yang sudah dihitung (B-10). */
export function rinciSjt(t: BarisHasil): HasilRinciSjt | null {
  const r = t.hasil_rinci;
  return t.jenis_tes === 'SJT' && r && 'jenis' in r && r.jenis === 'SJT' ? r : null;
}

/**
 * Empat aspek Kraepelin satu baris Koran, urut Ketahanan, Kualitas, Ketelitian, Kestabilan (B-06).
 * Koran lama tanpa hasil_rinci (jawaban mentah sudah terhapus): Ketahanan dari skor akhir, tiga lainnya kosong.
 */
export function aspekKraepelin(t: BarisHasil): AspekTampil[] {
  const r = rinciKoran(t);
  if (!r) {
    return NAMA_ASPEK.map((nama) =>
      nama === 'Ketahanan'
        ? { nama, skor: t.skor_akhir, kategori: t.kategori, ket: t.skor_akhir === null ? 'Belum dihitung' : null }
        : { nama, skor: null, kategori: null, ket: 'Belum dihitung ulang' },
    );
  }
  const per: Record<NamaAspek, typeof r.ketahanan> = {
    Ketahanan: r.ketahanan,
    Kualitas: r.kualitas,
    Ketelitian: r.ketelitian,
    Kestabilan: r.kestabilan,
  };
  return NAMA_ASPEK.map((nama) => ({
    nama,
    skor: per[nama].skor,
    kategori: per[nama].kategori,
    ket: per[nama].skor === null ? 'Tidak dapat dihitung' : null,
  }));
}

const TIDAK_LOLOS_KEWAJARAN = 'Tidak lolos cek kewajaran';

const ALASAN_KEWAJARAN: Readonly<Record<string, string>> = {
  tanpa_jawaban: 'tanpa jawaban',
  interval_kosong: 'ada interval kosong',
  kualitas_rendah: 'Kualitas 30% atau kurang',
};

/**
 * Aturan tanda (Perlu perhatian, highlight Cetak PDF dan Ekspor Excel), satu tempat untuk semua keluaran:
 * - aspek Kraepelin: skor 1-2 (Kurang Sekali/Kurang), D-26 no. 3;
 * - TIU 5 dan TIU 6: hanya skor 1 (Kurang Sekali), D-27 no. 5 (temuan D-29, diperbaiki di B-14).
 * Warna chip skor di layar (nadaSkor) tidak memakai aturan ini.
 */
export const aspekKraepelinDitandai = (skor: number | null | undefined): boolean => skor != null && skor <= 2;
export const tiuDitandai = (skor: number | null | undefined): boolean => skor != null && skor <= 1;

/** Satu catatan perhatian: tes dan kelompok (tanpa nama tes) untuk kartu ringkasan, teks untuk Review dan Excel. */
export interface CatatanPerhatian {
  tes: JenisTes;
  kelompok: string;
  teks: string;
}

/**
 * Catatan "Perlu perhatian" satu peserta, urut tes baku (K-30; D-18 diubah HC 8 Des, D-20, B-11a):
 * - setiap aspek Kraepelin skor 1-2 (Kurang Sekali/Kurang) dan Kraepelin tidak lolos cek kewajaran;
 * - TIU 5 dan TIU 6 skor 1 (Kurang Sekali) saja, D-27 no. 5.
 * Papikostik tidak masuk (D-26 no. 3, D-31): "Belum sesuai" tidak ditandai, dan dimensi Rendah hanya diwarnai di
 * Cetak PDF; pill di layar dibahas lagi di B-13.
 * - setiap kompetensi SJT kategori Rendah (K-45, B-10). Keputusan "Tidak Direkomendasikan" tidak menjadi catatan tersendiri.
 * Nama kompetensi dari ketentuan server; tanpa ketentuan dipakai kodenya.
 */
export function catatanPerhatian(p: PesertaHasil, k: KetentuanTes | null = null): CatatanPerhatian[] {
  const catatan: CatatanPerhatian[] = [];
  for (const t of p.tes) {
    if (t.jenis_tes === 'PAPI') continue;
    if (t.jenis_tes === 'SJT') {
      const r = rinciSjt(t);
      if (!r?.valid) continue;
      for (const c of r.kompetensi) {
        // Kategori dari server (pecahan tepat, K-15), bukan dari persen yang sudah dibulatkan.
        if (c.kategori === 'Rendah') {
          catatan.push({
            tes: 'SJT',
            kelompok: 'Kompetensi Rendah',
            teks: `SJT: ${namaKompetensiSjt(c.kode, k)} ${persenSjt(c.persen, 1)} (${c.kategori})`,
          });
        }
      }
      continue;
    }
    if (t.jenis_tes !== 'KORAN') {
      if (tiuDitandai(t.skor_akhir)) {
        const nama = LABEL_TES_SINGKAT[t.jenis_tes];
        catatan.push({ tes: t.jenis_tes, kelompok: 'Kurang Sekali', teks: `${nama}: ${t.skor_akhir} (${t.kategori ?? '-'})` });
      }
      continue;
    }
    for (const a of aspekKraepelin(t)) {
      if (aspekKraepelinDitandai(a.skor)) {
        catatan.push({ tes: 'KORAN', kelompok: `${a.nama} Kurang`, teks: `Kinerja: ${a.nama} ${a.skor} (${a.kategori ?? '-'})` });
      }
    }
    const r = rinciKoran(t);
    if (r && !r.lolos_kewajaran) {
      const alasan = r.alasan_kewajaran.map((x) => ALASAN_KEWAJARAN[x] ?? x).join(', ');
      catatan.push({ tes: 'KORAN', kelompok: TIDAK_LOLOS_KEWAJARAN, teks: `Kinerja: tidak lolos cek kewajaran (${alasan})` });
    }
  }
  return catatan;
}

export interface GrupPerhatian {
  tes: JenisTes;
  judul: string;
  baris: { label: string; jumlah: number }[];
}

/** Urutan baris di grup Kraepelin: empat aspek, lalu cek kewajaran. Grup lain hanya punya satu jenis catatan. */
const URUTAN_KRAEPELIN: readonly string[] = [...NAMA_ASPEK.map((n) => `${n} Kurang`), TIDAK_LOLOS_KEWAJARAN];

/** Kartu Perlu perhatian: jumlah catatan per tes (urut baku) dan per kelompok. Tes tanpa catatan tidak ikut. */
export function ringkasPerhatian(
  daftar: PesertaHasil[],
  k: KetentuanTes | null = null,
): { peserta: number; catatan: number; grup: GrupPerhatian[] } {
  const perTes = new Map<JenisTes, Map<string, number>>();
  let peserta = 0;
  let catatan = 0;
  for (const p of daftar) {
    const c = catatanPerhatian(p, k);
    if (c.length > 0) peserta++;
    catatan += c.length;
    for (const x of c) {
      const kelompok = perTes.get(x.tes) ?? new Map<string, number>();
      kelompok.set(x.kelompok, (kelompok.get(x.kelompok) ?? 0) + 1);
      perTes.set(x.tes, kelompok);
    }
  }
  const grup = DAFTAR_TES.filter((tes) => perTes.has(tes)).map((tes) => ({
    tes,
    judul: tes === 'KORAN' ? 'Kraepelin' : LABEL_TES[tes],
    baris: [...perTes.get(tes)!]
      .map(([label, jumlah]) => ({ label, jumlah }))
      .sort((a, b) => URUTAN_KRAEPELIN.indexOf(a.label) - URUTAN_KRAEPELIN.indexOf(b.label)),
  }));
  return { peserta, catatan, grup };
}

// ---------- Review peserta (B-12) ----------

/** Nama tes singkat di Review: Koran, TIU 5, TIU 6. */
export const LABEL_TES_SINGKAT: Readonly<Record<string, string>> = {
  KORAN: 'Koran',
  TIU5: 'TIU 5',
  TIU6: 'TIU 6',
  PAPI: 'Papikostik',
  SJT: 'SJT',
};

/**
 * Kolom Keterangan Review (prototipe v54): "22 interval × 26 dtk · 572 dtk", "30 soal · 600 dtk", "8 × 5 butir · 600 dtk".
 * Angka dari ketentuan server; kosong bila server belum mengirimnya.
 */
export function keteranganTes(t: BarisHasil, k: KetentuanTes | null): string {
  if (!k) return '';
  if (t.jenis_tes === 'KORAN') {
    const x = k.KORAN;
    return `${x.jumlah_interval} interval × ${x.interval_detik} dtk · ${x.durasi_detik} dtk`;
  }
  if (t.jenis_tes === 'TIU5') return `${k.TIU5.jumlah_soal} soal · ${k.TIU5.durasi_detik} dtk`;
  if (t.jenis_tes === 'TIU6') return `${k.TIU6.jumlah_soal} × ${k.TIU6.butir_per_soal} butir · ${k.TIU6.durasi_detik} dtk`;
  if (t.jenis_tes === 'PAPI' && k.PAPI) return `${k.PAPI.jumlah_nomor} nomor · anjuran ${k.PAPI.anjuran_detik} dtk`;
  if (t.jenis_tes === 'SJT' && k.SJT && t.level) {
    const soal = k.SJT.jumlah_soal[t.level];
    const durasi = k.SJT.durasi_detik[t.level];
    if (soal !== undefined && durasi !== undefined) return `${soal} soal · ${durasi} dtk`;
  }
  return '';
}

// ---------- SJT (B-10) ----------

/**
 * Persen SJT untuk tampilan dengan koma desimal, tanpa nol di belakang seperti prototipe v54 HcCetakSupervisor:
 * "100%", "83,3%", "81,67%". Kompetensi paling banyak 1 desimal, nilai akhir 2 desimal. Angka sudah dibulatkan server
 * (setengah ke atas); di sini hanya diformat, keputusan tidak diturunkan dari angka ini.
 */
export function persenSjt(nilai: number, desimal: 1 | 2): string {
  return `${String(Number(nilai.toFixed(desimal))).replace('.', ',')}%`;
}

/** Nama kompetensi dari ketentuan server, contoh "Conflict Management"; tanpa ketentuan: kodenya. */
export function namaKompetensiSjt(kode: string, k: KetentuanTes | null): string {
  return k?.SJT?.kompetensi.find((x) => x.kode === kode)?.nama ?? kode;
}

/**
 * Keadaan hasil SJT, dibedakan supaya layar jujur:
 * - belum: belum dihitung server (mis. bank belum lengkap);
 * - tidak_valid: ada jawaban tersimpan yang tidak sah, tanpa skor;
 * - valid: persentase kompetensi, nilai akhir, dan keputusan tersedia.
 */
export type KeadaanSjt =
  | { jenis: 'belum' }
  | { jenis: 'tidak_valid'; dijawab: number; total: number }
  | { jenis: 'valid'; rinci: HasilRinciSjt & { nilai_akhir: number; keputusan: string } };

export function keadaanSjt(t: BarisHasil): KeadaanSjt {
  const r = rinciSjt(t);
  if (!r) return { jenis: 'belum' };
  if (!r.valid || r.nilai_akhir === null || r.keputusan === null) {
    return { jenis: 'tidak_valid', dijawab: r.jumlah_dijawab, total: r.jumlah_soal };
  }
  return { jenis: 'valid', rinci: { ...r, nilai_akhir: r.nilai_akhir, keputusan: r.keputusan } };
}

/** Satu kompetensi SJT untuk laporan: nama dan definisi kategori dari norma; teks null = tidak ada di norma. */
export interface BarisKompetensiSjt {
  kode: string;
  nama: string;
  persen: number;
  kategori: string;
  /** Kompetensi Rendah: disorot hanya di Cetak PDF (K-45). */
  rendah: boolean;
  definisi: string | null;
}

/**
 * Kompetensi urut server (urutan baku) dilengkapi nama dan definisi yang sesuai kategori peserta (D-33 no. 1).
 * Nama: norma, lalu ketentuan server, lalu kode. Definisi tidak dikarang: null bila norma tidak memuatnya.
 */
export function kompetensiSjtLaporan(r: HasilRinciSjt, norma: NormaSjt | null, k: KetentuanTes | null): BarisKompetensiSjt[] {
  return r.kompetensi.map((c) => {
    const n = norma?.kompetensi.find((x) => x.kode === c.kode);
    const definisi = n && c.kategori !== 'kode' && c.kategori !== 'nama' ? n[c.kategori] : undefined;
    return {
      kode: c.kode,
      nama: n?.nama ?? namaKompetensiSjt(c.kode, k),
      persen: c.persen,
      kategori: c.kategori,
      rendah: c.kategori === 'Rendah',
      definisi: typeof definisi === 'string' && definisi.trim() ? definisi : null,
    };
  });
}

/** Deskripsi Hasil Asesmen untuk keputusan akhir dari norma; null bila tidak ada (ditulis "Teks norma tidak tersedia"). */
export function deskripsiKeputusanSjt(keputusan: string, norma: NormaSjt | null): string | null {
  return norma?.keputusan.find((x) => x.keputusan === keputusan)?.deskripsi ?? null;
}

/** Ada SJT valid di daftar ini, jadi norma SJT wajib dimuat sebelum Cetak PDF atau Ekspor Excel. */
export function perluNormaSjt(peserta: PesertaHasil[]): boolean {
  return peserta.some((p) => p.tes.some((t) => keadaanSjt(t).jenis === 'valid'));
}

/** Teks singkat SJT: "81,67% · Layak Dipertimbangkan", "Belum dihitung", "Hasil tidak valid: jawaban tidak sah (5/8)". */
export function teksKeadaanSjt(s: KeadaanSjt): string {
  if (s.jenis === 'belum') return 'Belum dihitung';
  if (s.jenis === 'tidak_valid') return `Hasil tidak valid: jawaban tidak sah (${s.dijawab}/${s.total})`;
  return `${persenSjt(s.rinci.nilai_akhir, 2)} · ${s.rinci.keputusan}`;
}

// ---------- Papikostik (B-08) ----------

/** "Sesuai" / "Belum sesuai" (D-26 no. 2). Bukan highlight dan bukan Perlu perhatian. */
export const labelKecocokan = (sesuai: boolean): string => (sesuai ? 'Sesuai' : 'Belum sesuai');

/** 889 menjadi "14:49"; null menjadi "–". */
export function formatDurasi(detik: number | null | undefined): string {
  if (detik === null || detik === undefined || detik < 0) return '–';
  return `${Math.floor(detik / 60)}:${String(detik % 60).padStart(2, '0')}`;
}

/**
 * Keadaan hasil Papikostik untuk tabel dan Review, dibedakan supaya layar jujur (kritik pak Kundang):
 * - tidak_selesai: dihentikan batas pengaman 30 menit (TIDAK_SELESAI), tanpa skor;
 * - belum: belum dihitung server (mis. norma belum dipasang);
 * - tidak_valid: dihitung tetapi tidak diinterpretasi (jawaban belum lengkap atau tidak sah);
 * - valid: skor 20 dimensi dan kecocokan tersedia.
 */
export type KeadaanPapi =
  | { jenis: 'tidak_selesai'; dijawab: number | null; total: number | null }
  | { jenis: 'belum' }
  | { jenis: 'tidak_valid'; alasan: string; dijawab: number; total: number }
  | { jenis: 'valid'; rinci: HasilRinciPapi };

export function keadaanPapi(t: BarisHasil, k: KetentuanTes | null): KeadaanPapi {
  if (t.status === 'TIDAK_SELESAI') return { jenis: 'tidak_selesai', dijawab: t.jumlah_dijawab, total: k?.PAPI?.jumlah_nomor ?? null };
  const r = rinciPapi(t);
  if (!r) return { jenis: 'belum' };
  if (!r.valid) {
    const alasan = r.alasan_tidak_valid === 'BELUM_LENGKAP' ? 'jawaban belum lengkap' : 'jawaban tidak sah';
    return { jenis: 'tidak_valid', alasan, dijawab: r.jumlah_dijawab, total: r.jumlah_nomor };
  }
  return { jenis: 'valid', rinci: r };
}

/** Teks singkat keadaan Papikostik yang tidak valid: "Tidak selesai (74/90)", "Belum dihitung", "Hasil tidak valid (...)". */
export function teksKeadaanPapi(s: KeadaanPapi): string {
  if (s.jenis === 'tidak_selesai') {
    return s.dijawab === null ? 'Tidak selesai' : `Tidak selesai (${s.dijawab}${s.total === null ? ' terjawab' : `/${s.total}`})`;
  }
  if (s.jenis === 'belum') return 'Belum dihitung';
  if (s.jenis === 'tidak_valid') return `Hasil tidak valid: ${s.alasan} (${s.dijawab}/${s.total})`;
  return s.rinci.kecocokan.map((c) => `${c.dimensi} ${labelKecocokan(c.sesuai)}`).join(' · ') || 'Tanpa dimensi penentu';
}

// ---------- Papikostik di Cetak PDF dan Ekspor Excel (B-08 commit 3) ----------

/** Satu dimensi untuk laporan: skor dan kategori dari server, nama dan teks dari norma. Teks null = tidak ada di norma. */
export interface BarisDimensiPapi {
  kode: string;
  nama: string | null;
  skor: number;
  kategori: string;
  ekstrem: boolean;
  interpretasi: string | null;
  kesimpulan: string | null;
}

/** Satu dimensi penentu untuk laporan: nama dan definisi dari norma level peserta. */
export interface BarisKecocokanPapi extends KecocokanPapi {
  nama: string | null;
  definisi: string | null;
}

/** Teks pengganti di PDF/Excel bila norma tidak memuat teks yang dicari (tidak dikarang, tidak dikosongkan diam-diam). */
export const TEKS_NORMA_HILANG = 'Teks norma tidak tersedia';

const KATEGORI_NORMA = ['Tinggi', 'Sedang', 'Rendah'] as const;
const kategoriNorma = (k: string): k is (typeof KATEGORI_NORMA)[number] => (KATEGORI_NORMA as readonly string[]).includes(k);

/** Dimensi urut laporan (urutan dari server, sama dengan norma) dilengkapi nama, interpretasi, dan kesimpulan. */
export function dimensiPapiLaporan(r: HasilRinciPapi, norma: NormaPapi | null): BarisDimensiPapi[] {
  return r.dimensi.map((d) => {
    const n = norma?.dimensi.find((x) => x.kode === d.kode);
    const teks = n && kategoriNorma(d.kategori) ? n[d.kategori] : null;
    return {
      kode: d.kode,
      nama: n?.nama ?? null,
      skor: d.skor,
      kategori: d.kategori,
      ekstrem: d.ekstrem,
      interpretasi: teks?.interpretasi ?? null,
      kesimpulan: teks?.kesimpulan ?? null,
    };
  });
}

/** Kecocokan dimensi penentu dilengkapi nama dan definisi dari norma level peserta. */
export function kecocokanPapiLaporan(r: HasilRinciPapi, level: string, norma: NormaPapi | null): BarisKecocokanPapi[] {
  const def = norma?.definisi_penentu[level];
  return r.kecocokan.map((c) => ({ ...c, nama: def?.[c.dimensi]?.nama ?? null, definisi: def?.[c.dimensi]?.definisi ?? null }));
}

/** Ada Papikostik valid di daftar ini, jadi norma wajib dimuat sebelum Cetak PDF atau Ekspor Excel. */
export function perluNormaPapi(peserta: PesertaHasil[]): boolean {
  return peserta.some((p) => p.tes.some((t) => rinciPapi(t)?.valid === true));
}

// ---------- Nama dimensi Papikostik di layar HC (B-08 commit 4, prototipe v54) ----------

/** Kode ke nama dimensi. Kosong bila norma belum dipasang: layar lalu memakai kode saja, nama tidak dikarang. */
export type PetaNamaDimensi = ReadonlyMap<string, string>;

export function petaNamaDimensi(daftar: NamaDimensiPapi[] | null | undefined): PetaNamaDimensi {
  return new Map((daftar ?? []).map((d) => [d.kode, d.nama]));
}

/** Panel dan kecocokan: "Leadership role (L)"; tanpa nama: "L". */
export function namaDenganKode(kode: string, peta: PetaNamaDimensi): string {
  const nama = peta.get(kode);
  return nama ? `${nama} (${kode})` : kode;
}

/** Tabel 20 dimensi di Review: "L - Leadership role"; tanpa nama: "L". */
export function kodeDenganNama(kode: string, peta: PetaNamaDimensi): string {
  const nama = peta.get(kode);
  return nama ? `${kode} - ${nama}` : kode;
}

/** Skor dari skor maksimal: "5 dari 9"; tanpa ketentuan server: "skor 5". */
export const skorDariMaks = (skor: number, k: KetentuanTes | null): string =>
  k?.PAPI ? `${skor} dari ${k.PAPI.skor_maks}` : `skor ${skor}`;

/** Legenda kategori Review, tertinggi dulu (prototipe v54): "Tinggi 6-9", "Sedang 4-5", "Rendah 0-3". Kosong bila server lama. */
export function legendaKategoriPapi(k: KetentuanTes | null): string[] {
  return [...(k?.PAPI?.kategori ?? [])].sort((a, b) => b.min - a.min).map((x) => `${x.kategori} ${x.min}-${x.maks}`);
}

/** Ketentuan satu dimensi penentu: "skor ≥ 5" / "skor ≤ 4". */
export const teksKetentuanPapi = (c: KecocokanPapi): string => `skor ${c.arah === '>=' ? '≥' : '≤'} ${c.ambang}`;

/** Skor Koran di Review: "(2, 4, 4, 5)" urut Ketahanan, Kualitas, Ketelitian, Kestabilan; "–" bila tidak ada. */
export function tupelSkorKoran(t: BarisHasil): string {
  return `(${aspekKraepelin(t).map((a) => a.skor ?? '–').join(', ')})`;
}

/**
 * Kalimat cek kewajaran di Analisa Tes Kinerja (prototipe v54). Batas Kualitas dari ketentuan server (skoring.json).
 * null bila Koran lama tanpa hasil rinci.
 */
export function kalimatKewajaran(r: HasilRinciKoran | null | undefined, k: KetentuanTes | null): { lolos: boolean; teks: string } | null {
  if (!r) return null;
  const batas = k ? `${k.KORAN.kewajaran_kualitas_maks_persen}%` : 'batas minimal';
  if (r.lolos_kewajaran) {
    return { lolos: true, teks: `Cek kewajaran lolos: tidak ada interval kosong dan Kualitas Kerja di atas ${batas}.` };
  }
  const alasan = r.alasan_kewajaran.map((x) =>
    x === 'tanpa_jawaban' ? 'tidak ada jawaban' : x === 'interval_kosong' ? 'ada interval kosong sebelum jawaban terakhir' : `Kualitas Kerja ${batas} atau kurang`,
  );
  return { lolos: false, teks: `Cek kewajaran tidak lolos: ${alasan.join('; ')}.` };
}

/** "TIU 5: Baik · TIU 6: Cukup · Koran: Rata-Rata · Papikostik: L Sesuai · P Belum sesuai" */
export function ringkasHasil(p: PesertaHasil): string {
  return p.tes
    .map((t) => {
      const nama = t.jenis_tes === 'KORAN' ? 'Koran' : LABEL_TES[t.jenis_tes];
      if (t.jenis_tes === 'PAPI') return `${nama}: ${teksKeadaanPapi(keadaanPapi(t, null))}`;
      if (t.jenis_tes === 'SJT') return `${nama}: ${teksKeadaanSjt(keadaanSjt(t))}`;
      return `${nama}: ${t.kategori ?? 'belum dihitung'}`;
    })
    .join(' · ');
}

/** "2026-11-10" menjadi "10 November 2026". */
export function formatTanggal(tanggal: string): string {
  const [t, b, h] = tanggal.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(t, b - 1, h)));
}

/** "2026-11-10" menjadi "10 Nov 2026" (kolom Sesi tabel Hasil, prototipe v54: satu baris). */
export function formatTanggalPendek(tanggal: string): string {
  const [t, b, h] = tanggal.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(t, b - 1, h)));
}

/** "2026-12-08" menjadi "Selasa, 8 Desember 2026" (judul Overview). */
export function formatHariTanggal(tanggal: string): string {
  const [t, b, h] = tanggal.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(t, b - 1, h)),
  );
}

// ---------- Overview (B-15) ----------

/** "08:30" menjadi "08.30" (penulisan jam Indonesia, seperti prototipe). */
export const jamTitik = (jam: string): string => jam.replace(':', '.');

const menitDari = (jam: string): number => {
  const [h, m] = jam.split(':').map(Number);
  return h * 60 + m;
};

/** Jadwal hari ini urut jam buka, lalu nama sesi, lalu urut baku tes (Koran, TIU 5, TIU 6). */
export function urutJadwal(jadwal: JadwalHariIni[]): JadwalHariIni[] {
  return [...jadwal].sort(
    (a, b) =>
      menitDari(a.waktu_buka) - menitDari(b.waktu_buka) ||
      a.nama_sesi.localeCompare(b.nama_sesi, 'id') ||
      a.sesi_id - b.sesi_id ||
      DAFTAR_TES.indexOf(a.jenis_tes) - DAFTAR_TES.indexOf(b.jenis_tes),
  );
}

/** Token disamarkan untuk tampilan awal: "AB3C-D12K" menjadi "••••-••••" (prototipe v54). */
export const samarkanToken = (token: string): string => token.replace(/[^-]/g, '•');

export interface SkalaGantt {
  /** Label sumbu berjarak sama, contoh ["07.00", "08.00"]; paling banyak tujuh (B-6). */
  tick: string[];
  /** Posisi bar dalam persen lebar lintasan, urutan sama dengan jadwal masukan. */
  bar: { kiri: number; lebar: number }[];
}

const LANGKAH_JAM = [1, 2, 3, 4] as const;
const RUAS_MAKS = 6;

/**
 * Sumbu gantt: dari jam bulat sebelum jam buka paling awal sampai jam bulat sesudah jam tutup paling akhir (minimal satu
 * jam). Rentang panjang memakai langkah 2, 3, atau 4 jam supaya label tidak bertumpuk (B-6); kedua ujung dibulatkan ke
 * kelipatan langkah, jadi tetap di dalam 00.00-24.00. null bila tidak ada jadwal.
 */
export function skalaGantt(jadwal: JadwalHariIni[]): SkalaGantt | null {
  if (jadwal.length === 0) return null;
  const jamAwal = Math.floor(Math.min(...jadwal.map((j) => menitDari(j.waktu_buka))) / 60);
  const jamAkhir = Math.max(jamAwal + 1, Math.ceil(Math.max(...jadwal.map((j) => menitDari(j.waktu_tutup))) / 60));
  const turun = (l: number): number => Math.floor(jamAwal / l) * l;
  const naik = (l: number): number => Math.ceil(jamAkhir / l) * l;
  const langkah = LANGKAH_JAM.find((l) => (naik(l) - turun(l)) / l <= RUAS_MAKS) ?? 4;
  const awal = turun(langkah);
  const akhir = naik(langkah);
  const total = (akhir - awal) * 60;
  const persen = (menit: number): number => Math.round((menit / total) * 10000) / 100;
  return {
    tick: Array.from({ length: (akhir - awal) / langkah + 1 }, (_, i) => `${String(awal + i * langkah).padStart(2, '0')}.00`),
    bar: jadwal.map((j) => {
      const kiri = persen(menitDari(j.waktu_buka) - awal * 60);
      return { kiri, lebar: Math.max(0, persen(menitDari(j.waktu_tutup) - awal * 60) - kiri) };
    }),
  };
}

/**
 * Status per sesi untuk donut dan badge Overview (B-15, disetujui pemilik proyek 8 Desember): sesi berisi beberapa tes
 * dengan jam berbeda. Selesai bila semua tesnya selesai, Belum mulai bila belum ada yang mulai, selain itu Berjalan.
 */
export function statusPerSesi(jadwal: JadwalHariIni[]): Record<StatusJadwal, number> & { total: number } {
  const per = new Map<number, StatusJadwal[]>();
  for (const j of jadwal) per.set(j.sesi_id, [...(per.get(j.sesi_id) ?? []), j.status]);
  const hasil = { BELUM_MULAI: 0, BERJALAN: 0, SELESAI: 0, total: per.size };
  for (const status of per.values()) {
    if (status.every((s) => s === 'SELESAI')) hasil.SELESAI++;
    else if (status.every((s) => s === 'BELUM_MULAI')) hasil.BELUM_MULAI++;
    else hasil.BERJALAN++;
  }
  return hasil;
}

/**
 * Jadwal ringkas untuk tabel Token (prototipe v54): ["Sel, 10 Nov", "08.00-10.00"]. Dua bagian supaya di kolom sempit
 * barisnya turun di antara tanggal dan jam. Tanggal YYYY-MM-DD, jam HH:MM.
 */
export function jadwalSingkat(tanggal: string, buka: string, tutup: string): [string, string] {
  const jam = `${jamTitik(buka)}-${jamTitik(tutup)}`;
  const [t, b, h] = tanggal.split('-').map(Number);
  if (!t || !b || !h) return [tanggal, jam];
  const hari = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(t, b - 1, h)))
    .replace(/\./g, '');
  return [hari, jam];
}

// ---------- grafik ----------

export interface UkuranGrafik {
  lebar: number;
  tinggi: number;
  kiri: number;
  kanan: number;
  atas: number;
  bawah: number;
}

export const UKURAN_GRAFIK: UkuranGrafik = { lebar: 760, tinggi: 260, kiri: 44, kanan: 16, atas: 16, bawah: 40 };

export interface SkalaGrafik {
  maks: number;
  x: number[];
  garis: Record<keyof Interval, string>;
  titik: Record<keyof Interval, { x: number; y: number }[]>;
  gridY: { y: number; label: number }[];
  dasarY: number;
}

/** Batas atas sumbu y: kelipatan 4 terdekat ke atas (minimal 4), supaya 4 garis bantu berlabel bilangan bulat. */
export function batasAtas(nilaiMaks: number): number {
  return Math.max(4, Math.ceil(nilaiMaks / 4) * 4);
}

/** Posisi titik dan garis untuk grafik garis tiga seri (dikerjakan, benar, salah). */
export function skalaGrafik(interval: Interval[], u: UkuranGrafik = UKURAN_GRAFIK): SkalaGrafik {
  const maks = batasAtas(Math.max(0, ...interval.map((x) => x.dikerjakan)));
  const lebarIsi = u.lebar - u.kiri - u.kanan;
  const dasarY = u.tinggi - u.bawah;
  const tinggiIsi = dasarY - u.atas;
  const langkah = interval.length > 1 ? lebarIsi / (interval.length - 1) : 0;
  const x = interval.map((_, i) => +(u.kiri + i * langkah).toFixed(1));
  const y = (v: number): number => +(dasarY - (v / maks) * tinggiIsi).toFixed(1);

  const seri = (k: keyof Interval) => interval.map((iv, i) => ({ x: x[i], y: y(iv[k]) }));
  const titik = { dikerjakan: seri('dikerjakan'), benar: seri('benar'), salah: seri('salah') };
  const garis = {
    dikerjakan: titik.dikerjakan.map((t) => `${t.x},${t.y}`).join(' '),
    benar: titik.benar.map((t) => `${t.x},${t.y}`).join(' '),
    salah: titik.salah.map((t) => `${t.x},${t.y}`).join(' '),
  };
  const gridY = [0, 1, 2, 3, 4].map((k) => ({ y: y((maks / 4) * k), label: (maks / 4) * k }));
  return { maks, x, garis, titik, gridY, dasarY };
}

// ---------- CSV ----------

/**
 * CSV untuk Excel: BOM UTF-8, pemisah titik koma (Excel dengan pengaturan Indonesia), CRLF.
 * Nilai yang diawali = + - @ diberi tanda kutip tunggal supaya tidak dijalankan sebagai rumus.
 */
export function buatCsv(kepala: string[], baris: (string | number | null | undefined)[][], pemisah = ';'): string {
  const sel = (v: string | number | null | undefined): string => {
    let s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /["\r\n;,]/.test(s) || s.includes(pemisah) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + [kepala, ...baris].map((b) => b.map(sel).join(pemisah)).join('\r\n') + '\r\n';
}

/** Unduh teks sebagai berkas di browser. */
export function unduh(namaBerkas: string, isi: string, tipe = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([isi], { type: tipe }));
  const a = document.createElement('a');
  a.href = url;
  a.download = namaBerkas;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
