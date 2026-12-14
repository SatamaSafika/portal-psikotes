// Isi workbook laporan hasil (Excel .xlsx): rekap per peserta, detail per jenis tes, dan keterangan ekspor.
// Data sama dengan yang tampil di halaman Hasil dan laporan (sudah mengikuti filter aktif). Tanpa kunci jawaban.
import { DAFTAR_TES, LABEL_TES, type JenisTes } from '../core/model';
import {
  NAMA_ASPEK,
  TEKS_NORMA_HILANG,
  aspekKraepelin,
  aspekKraepelinDitandai,
  catatanPerhatian,
  deskripsiKeputusanSjt,
  dimensiPapiLaporan,
  kecocokanPapiLaporan,
  keadaanPapi,
  keadaanSjt,
  kompetensiSjtLaporan,
  labelKecocokan,
  labelLevel,
  teksKeadaanPapi,
  teksKeadaanSjt,
  teksDepartemen,
  teksKetentuanPapi,
  kalimatKewajaran,
  rinciKoran,
  tiuDitandai,
} from './admin-alat';
import { LABEL_STATUS, type BarisHasil, type KetentuanTes, type NormaPapi, type NormaSjt, type PesertaHasil } from './admin-model';
import { sorot, type Kolom, type Lembar, type Nilai } from './xlsx';

/**
 * Bahan lembar Papikostik (B-08 commit 3) dan SJT (B-10 commit 3). Norma wajib dimuat halaman Hasil bila ada hasil
 * valid tes itu (ekspor ditolak bila gagal); null di sini hanya terjadi tanpa hasil valid, dan sel teks lalu bertuliskan
 * "Teks norma tidak tersedia".
 */
export interface BahanPapi {
  norma: NormaPapi | null;
  normaSjt?: NormaSjt | null;
  ketentuan: KetentuanTes | null;
}

export interface KeteranganEkspor {
  /** "2026-11-09 14:30:00" waktu ekspor (jam komputer admin). */
  waktu: string;
  jenis: JenisTes | '';
  sesi: string;
  tanggal: string;
  /** Teks Cari nama di halaman Hasil (kosong = tanpa filter nama). */
  cari?: string;
}

const mode = (p: { mode: string }): string => (p.mode === 'KELOMPOK' ? 'Serentak' : 'Individu');
const tes = (p: PesertaHasil, j: JenisTes): BarisHasil | undefined => p.tes.find((t) => t.jenis_tes === j);

/**
 * Aspek Kraepelin selain Ketahanan (B-14, D-35). Ketahanan sudah ada sebagai kolom lama "Kategori" dan "Skor akhir"
 * Koran (nama dan posisi dipertahankan, keputusan pemilik proyek 14 Des), jadi tidak diulang.
 */
const ASPEK_TAMBAHAN = NAMA_ASPEK.filter((n) => n !== 'Ketahanan');

/** Kolom Skor dan Kategori per aspek tambahan, lalu Cek kewajaran. */
const kolomAspek = (awalan: string): Kolom[] => [
  ...ASPEK_TAMBAHAN.flatMap((n): Kolom[] => [{ judul: `${awalan}${n} Skor`, jenis: 'angka' }, { judul: `${awalan}${n} Kategori` }]),
  { judul: `${awalan}Cek kewajaran` },
];

/**
 * Isi kolom aspek satu baris Koran; kosong semua bila peserta tidak mengikuti Koran. Skor 1-2 di-highlight.
 * Koran lama tanpa hasil rinci: kategori bertuliskan "Belum dihitung ulang", tidak dianggap lolos atau 0.
 */
function nilaiAspek(k: BarisHasil | undefined, ketentuan: KetentuanTes | null): Nilai[] {
  if (!k) return kolomAspek('').map(() => undefined);
  const aspek = aspekKraepelin(k).filter((a) => a.nama !== 'Ketahanan');
  const w = kalimatKewajaran(rinciKoran(k), ketentuan);
  return [
    ...aspek.flatMap((a) => {
      const tanda = aspekKraepelinDitandai(a.skor);
      return [sorot(a.skor, tanda), sorot(a.kategori ?? a.ket, tanda)];
    }),
    w ? sorot(w.teks, !w.lolos) : 'Belum dihitung ulang',
  ];
}

/** Kategori dan Skor akhir satu tes TIU atau Koran, di-highlight menurut aturan tanda (admin-alat). */
function nilaiSkor(t: BarisHasil | undefined, kosong?: string): [Nilai, Nilai] {
  if (!t) return [undefined, undefined];
  const tanda = t.jenis_tes === 'KORAN' ? aspekKraepelinDitandai(t.skor_akhir) : tiuDitandai(t.skor_akhir);
  return [sorot(t.kategori ?? kosong, tanda), sorot(t.skor_akhir, tanda)];
}

/** Catatan per baris rekap: hal yang perlu diperhatikan HC. */
function catatan(p: PesertaHasil): string {
  const c: string[] = [];
  if (p.nama_sama) c.push('Nama sama untuk tes yang sama di sesi ini, tidak digabung');
  const habis = p.tes.filter((t) => t.status === 'WAKTU_HABIS').map((t) => LABEL_TES[t.jenis_tes]);
  if (habis.length > 0) c.push(`Waktu habis: ${habis.join(', ')}`);
  return c.join('; ');
}

function lembarRekap(peserta: PesertaHasil[], papi: BahanPapi): Lembar {
  const kolom: Kolom[] = [
    { judul: 'Nama' },
    { judul: 'Email' },
    { judul: 'Departemen' },
    { judul: 'Sesi' },
    { judul: 'Mode' },
    { judul: 'Tanggal tes', jenis: 'tanggal' },
    { judul: 'Tes diikuti' },
    { judul: 'TIU 5 Benar', jenis: 'angka' },
    { judul: 'TIU 5 Kategori' },
    { judul: 'TIU 5 Skor akhir', jenis: 'angka' },
    { judul: 'TIU 6 Benar', jenis: 'angka' },
    { judul: 'TIU 6 Kategori' },
    { judul: 'TIU 6 Skor akhir', jenis: 'angka' },
    { judul: 'Koran Benar', jenis: 'angka' },
    { judul: 'Koran N', jenis: 'angka' },
    { judul: 'Koran Kategori' },
    { judul: 'Koran Skor akhir', jenis: 'angka' },
    ...kolomAspek('Koran '),
    { judul: 'Papikostik Kecocokan' },
    { judul: 'SJT Nilai akhir (%)', jenis: 'persen-2' },
    { judul: 'SJT Keputusan akhir' },
    { judul: 'Persetujuan', jenis: 'tanggal-jam' },
    { judul: 'Perlu perhatian' },
    { judul: 'Catatan' },
  ];
  const baris = peserta.map((p): Nilai[] => {
    const t5 = tes(p, 'TIU5');
    const t6 = tes(p, 'TIU6');
    const k = tes(p, 'KORAN');
    const pp = tes(p, 'PAPI');
    const sj = tes(p, 'SJT');
    const sjt = sj ? keadaanSjt(sj) : null;
    const setuju = p.tes.map((t) => t.persetujuan_pada).filter((x): x is string => !!x).sort()[0] ?? null;
    return [
      p.nama,
      p.email,
      p.departemen,
      p.nama_sesi,
      mode(p),
      p.tanggal[0] ?? null,
      p.tes.map((t) => LABEL_TES[t.jenis_tes]).join(', '),
      t5?.jumlah_benar,
      ...nilaiSkor(t5),
      t6?.jumlah_benar,
      ...nilaiSkor(t6),
      k?.jumlah_benar,
      k?.n_koran,
      ...nilaiSkor(k),
      ...nilaiAspek(k, papi.ketentuan),
      pp ? teksKeadaanPapi(keadaanPapi(pp, papi.ketentuan)) : undefined,
      sjt?.jenis === 'valid' ? sjt.rinci.nilai_akhir : undefined,
      sjt ? (sjt.jenis === 'valid' ? sjt.rinci.keputusan : teksKeadaanSjt(sjt)) : undefined,
      setuju,
      catatanPerhatian(p, papi.ketentuan).map((c) => c.teks).join('; '),
      catatan(p),
    ];
  });
  return { nama: 'Rekap Peserta', kolom, baris };
}

function lembarTes(jenis: JenisTes, peserta: PesertaHasil[], ketentuan: KetentuanTes | null): Lembar {
  const koran = jenis === 'KORAN';
  const kolom: Kolom[] = [
    { judul: 'Nama' },
    { judul: 'Email' },
    { judul: 'Departemen' },
    { judul: 'Sesi' },
    { judul: 'Mode' },
    { judul: 'Tanggal tes', jenis: 'tanggal' },
    { judul: 'Status' },
    { judul: 'Selesai pada', jenis: 'tanggal-jam' },
    { judul: koran ? 'Dikerjakan' : 'Dijawab', jenis: 'angka' },
    { judul: 'Benar', jenis: 'angka' },
    { judul: 'Salah', jenis: 'angka' },
    ...(koran ? [{ judul: 'N (benar / 22)', jenis: 'angka' as const }] : []),
    { judul: 'Kategori' },
    { judul: 'Skor akhir', jenis: 'angka' },
    ...(koran ? kolomAspek('') : []),
    { judul: 'Persetujuan', jenis: 'tanggal-jam' },
    { judul: 'Versi persetujuan' },
  ];
  const baris = peserta.flatMap((p) =>
    p.tes
      .filter((t) => t.jenis_tes === jenis)
      .map((t): Nilai[] => [
        p.nama,
        t.email,
        teksDepartemen(t.departemen),
        t.nama_sesi,
        mode(t),
        t.tanggal,
        LABEL_STATUS[t.status] ?? t.status,
        t.selesai_pada,
        t.jumlah_dijawab,
        t.jumlah_benar,
        t.jumlah_salah,
        ...(koran ? [t.n_koran] : []),
        ...nilaiSkor(t, 'Belum dihitung'),
        ...(koran ? nilaiAspek(t, ketentuan) : []),
        t.persetujuan_pada,
        t.persetujuan_versi,
      ]),
  );
  return { nama: LABEL_TES[jenis].replace(' / ', ' - '), kolom, baris };
}

/**
 * Lembar Papikostik (B-08, D-31): satu baris per dimensi untuk hasil valid (20 baris per peserta) supaya mudah difilter
 * dan diurutkan di Excel; satu baris keadaan untuk Tidak selesai, Belum dihitung, atau Hasil tidak valid. Kolom Ekstrem
 * dan Interpretasi hanya ada di sini dan di PDF, tidak di layar.
 */
function lembarPapi(peserta: PesertaHasil[], papi: BahanPapi): Lembar {
  const kolom: Kolom[] = [
    { judul: 'Nama' },
    { judul: 'Email' },
    { judul: 'Departemen' },
    { judul: 'Sesi' },
    { judul: 'Mode' },
    { judul: 'Tanggal tes', jenis: 'tanggal' },
    { judul: 'Level' },
    { judul: 'Status' },
    { judul: 'Selesai pada', jenis: 'tanggal-jam' },
    { judul: 'Keadaan hasil' },
    { judul: 'Durasi (detik)', jenis: 'angka' },
    { judul: 'Anjuran (detik)', jenis: 'angka' },
    { judul: 'Kelebihan (detik)', jenis: 'angka' },
    { judul: 'Kode' },
    { judul: 'Dimensi' },
    { judul: 'Skor', jenis: 'angka' },
    { judul: 'Kategori' },
    { judul: 'Ekstrem' },
    { judul: 'Interpretasi' },
    { judul: 'Kesimpulan' },
    { judul: 'Penentu level' },
    { judul: 'Ketentuan' },
    { judul: 'Proporsi (%)', jenis: 'angka' },
    { judul: 'Kecocokan' },
  ];
  const baris = peserta.flatMap((p) =>
    p.tes
      .filter((t) => t.jenis_tes === 'PAPI')
      .flatMap((t): Nilai[][] => {
        const s = keadaanPapi(t, papi.ketentuan);
        const awal: Nilai[] = [
          p.nama,
          t.email,
          teksDepartemen(t.departemen),
          t.nama_sesi,
          mode(t),
          t.tanggal,
          labelLevel(t.level ?? p.level),
          LABEL_STATUS[t.status] ?? t.status,
          t.selesai_pada,
        ];
        if (s.jenis !== 'valid') return [[...awal, teksKeadaanPapi(s)]];
        const r = s.rinci;
        const durasi: Nilai[] = [r.durasi_detik, r.anjuran_detik, r.kelebihan_detik];
        const penentu = new Map(kecocokanPapiLaporan(r, t.level ?? p.level, papi.norma).map((c) => [c.dimensi, c]));
        return dimensiPapiLaporan(r, papi.norma).map((d): Nilai[] => {
          const c = penentu.get(d.kode);
          return [
            ...awal,
            'Valid',
            ...durasi,
            d.kode,
            d.nama ?? TEKS_NORMA_HILANG,
            sorot(d.skor, d.kategori === 'Rendah'),
            sorot(d.kategori, d.kategori === 'Rendah'),
            d.ekstrem ? 'Ya' : '',
            d.interpretasi ?? TEKS_NORMA_HILANG,
            d.kesimpulan ?? TEKS_NORMA_HILANG,
            c ? 'Ya' : '',
            c ? teksKetentuanPapi(c) : '',
            c?.proporsi_persen,
            c ? labelKecocokan(c.sesuai) : '',
          ];
        });
      }),
  );
  return { nama: LABEL_TES.PAPI, kolom, baris };
}

/**
 * Lembar SJT (B-10, Format Rekapitulasi Norma SJT, D-26 no. 9): satu baris per kompetensi untuk hasil valid supaya mudah
 * difilter; Nilai akhir, Keputusan akhir, dan Deskripsi diulang di tiap baris peserta. Satu baris keadaan untuk Belum
 * dihitung atau Hasil tidak valid. Definisi dan deskripsi hanya di sini dan di PDF.
 */
function lembarSjt(peserta: PesertaHasil[], bahan: BahanPapi): Lembar {
  const kolom: Kolom[] = [
    { judul: 'Nama' },
    { judul: 'Email' },
    { judul: 'Departemen' },
    { judul: 'Sesi' },
    { judul: 'Mode' },
    { judul: 'Tanggal tes', jenis: 'tanggal' },
    { judul: 'Level' },
    { judul: 'Status' },
    { judul: 'Selesai pada', jenis: 'tanggal-jam' },
    { judul: 'Keadaan hasil' },
    { judul: 'Dijawab', jenis: 'angka' },
    { judul: 'Jumlah soal', jenis: 'angka' },
    { judul: 'Kompetensi' },
    { judul: 'Persentase kompetensi (%)', jenis: 'persen' },
    { judul: 'Kategori' },
    { judul: 'Definisi' },
    { judul: 'Nilai akhir (%)', jenis: 'persen-2' },
    { judul: 'Keputusan akhir' },
    { judul: 'Deskripsi hasil asesmen' },
  ];
  const norma = bahan.normaSjt ?? null;
  const baris = peserta.flatMap((p) =>
    p.tes
      .filter((t) => t.jenis_tes === 'SJT')
      .flatMap((t): Nilai[][] => {
        const s = keadaanSjt(t);
        const awal: Nilai[] = [
          p.nama,
          t.email,
          teksDepartemen(t.departemen),
          t.nama_sesi,
          mode(t),
          t.tanggal,
          labelLevel(t.level ?? p.level),
          LABEL_STATUS[t.status] ?? t.status,
          t.selesai_pada,
        ];
        if (s.jenis !== 'valid') return [[...awal, teksKeadaanSjt(s)]];
        const r = s.rinci;
        const deskripsi = deskripsiKeputusanSjt(r.keputusan, norma) ?? TEKS_NORMA_HILANG;
        return kompetensiSjtLaporan(r, norma, bahan.ketentuan).map((c): Nilai[] => [
          ...awal,
          'Valid',
          r.jumlah_dijawab,
          r.jumlah_soal,
          c.nama,
          sorot(c.persen, c.kategori === 'Rendah'),
          sorot(c.kategori, c.kategori === 'Rendah'),
          c.definisi ?? TEKS_NORMA_HILANG,
          r.nilai_akhir,
          r.keputusan,
          deskripsi,
        ]);
      }),
  );
  return { nama: LABEL_TES.SJT, kolom, baris };
}

function lembarKeterangan(peserta: PesertaHasil[], k: KeteranganEkspor): Lembar {
  return {
    nama: 'Keterangan',
    kolom: [{ judul: 'Keterangan' }, { judul: 'Nilai' }],
    baris: [
      ['Diekspor pada', k.waktu],
      ['Filter jenis tes', k.jenis ? LABEL_TES[k.jenis] : 'Semua tes'],
      ['Filter sesi', k.sesi || 'Semua sesi'],
      ['Filter tanggal tes', k.tanggal || 'Semua tanggal'],
      ['Filter nama', k.cari?.trim() || 'Semua nama'],
      ['Jumlah peserta', peserta.length],
      ['Isi', 'Tes yang sudah selesai, ditambah Papikostik yang dihentikan (Tidak selesai, tanpa skor). Satu baris rekap per peserta per sesi.'],
      [
        'Departemen',
        'Isian peserta saat verifikasi, per tes. Rekap menggabungkan isian yang berbeda dengan " / "; "—" = tidak ada isian (tes sebelum fitur ini).',
      ],
      [
        'Kraepelin',
        'Koran Kategori dan Skor akhir = aspek Ketahanan (N). Kualitas, Ketelitian, Kestabilan, dan Cek kewajaran mengikuti ' +
          'aturan Kraepelin 4 aspek; "Belum dihitung ulang" = tes lama yang belum dihitung dengan aturan ini.',
      ],
      [
        'Highlight dan Perlu perhatian',
        'Sel merah: aspek Kraepelin Kurang/Kurang Sekali, cek kewajaran tidak lolos, TIU Kurang Sekali, dimensi Papikostik ' +
          'Rendah, kompetensi SJT Rendah. Kolom Perlu perhatian di Rekap sama dengan halaman Hasil (Papikostik tidak termasuk).',
      ],
      ['Skoring', 'Kategori dan skor akhir mengikuti aturan skoring yang dikonfirmasi HC. Koran: N = benar / 22, dibulatkan.'],
      [
        'Papikostik',
        'Satu baris per dimensi. Kecocokan dinilai per dimensi penentu level peserta; tidak ada kesimpulan keseluruhan. ' +
          'Ekstrem = skor sangat rendah atau sangat tinggi, bahan wawancara. Proporsi = skor dibanding skor maksimal, hanya keterangan.',
      ],
      [
        'SJT',
        'Satu baris per kompetensi. Persentase kompetensi = skor dibanding skor maksimal; nilai akhir = rata-rata persentase ' +
          'kompetensi. Kategori dan keputusan dihitung tanpa pembulatan; angka persen dibulatkan hanya untuk tampilan.',
      ],
      ['Kerahasiaan', 'Dokumen internal HC. Berisi data pribadi peserta; data dihapus dari sistem 4 bulan setelah tanggal tes.'],
    ],
  };
}

/**
 * Lembar-lembar workbook. Rekap memuat semua tes peserta yang lolos filter; lembar detail hanya untuk jenis tes
 * yang dipilih (atau semua jenis yang punya data bila filter jenis kosong).
 */
export function lembarLaporan(
  peserta: PesertaHasil[],
  k: KeteranganEkspor,
  papi: BahanPapi = { norma: null, ketentuan: null },
): Lembar[] {
  const jenis = DAFTAR_TES.filter((j) => (k.jenis ? j === k.jenis : peserta.some((p) => tes(p, j))));
  return [
    lembarRekap(peserta, papi),
    ...jenis.map((j) => (j === 'PAPI' ? lembarPapi(peserta, papi) : j === 'SJT' ? lembarSjt(peserta, papi) : lembarTes(j, peserta, papi.ketentuan))),
    lembarKeterangan(peserta, k),
  ];
}
