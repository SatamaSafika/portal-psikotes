// Data DUMMY (domain contoh.test).
import { tampilToken } from '../halaman/verifikasi';
import type { JenisTes } from '../core/model';
import {
  aspekKraepelin,
  aspekKraepelinDitandai,
  batasAtas,
  buatCsv,
  catatanPerhatian,
  formatHariTanggal,
  formatTanggal,
  formatTanggalPendek,
  jamTitik,
  jadwalSingkat,
  kalimatKewajaran,
  kelompokkanPeserta,
  keteranganTes,
  labelLevel,
  tupelSkorKoran,
  nadaSkor,
  persenKuota,
  ringkasHasil,
  samarkanToken,
  ringkasPerhatian,
  tiuDitandai,
  skalaGantt,
  skalaGrafik,
  statusPerSesi,
  uraiEmail,
  uraiKuota,
  uraiPeserta,
  urutJadwal,
} from './admin-alat';
import type { BarisHasil, HasilRinciKoran, Interval, JadwalHariIni, KetentuanTes, NilaiAspek } from './admin-model';

describe('tabel hasil v54 (B-11)', () => {
  const aspek = (skor: number | null, kategori: string | null): NilaiAspek => ({ nilai: skor, skor, kategori });
  const rinci = (ubah: Partial<HasilRinciKoran> = {}): HasilRinciKoran => ({
    versi_skema: 1,
    ketahanan: aspek(2, 'Kurang'),
    kualitas: aspek(4, 'Baik'),
    ketelitian: aspek(1, 'Kurang Sekali'),
    kestabilan: aspek(null, null),
    rata_rata_benar: 10,
    interval_dihitung: 1,
    lolos_kewajaran: true,
    alasan_kewajaran: [],
    ...ubah,
  });
  const koran = (ubah: Partial<BarisHasil>): BarisHasil => ({
    ujian_id: 1, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-12-07', jenis_tes: 'KORAN', level: 'OPERATOR', mode: 'INDIVIDU',
    email: 'satu@contoh.test', nama: 'Peserta Satu', status: 'DIKIRIM', selesai_pada: null, jumlah_benar: 120, jumlah_salah: 10,
    jumlah_dijawab: 130, n_koran: 5, kategori: 'Kurang Sekali', skor_akhir: 1, ringkasan_interval: null, persetujuan_pada: null,
    persetujuan_versi: null, catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
  });
  const KATEGORI_TIU = ['', 'Kurang Sekali', 'Kurang', 'Cukup', 'Baik', 'Baik Sekali'];
  const tiu = (jenis_tes: JenisTes, skor_akhir: number): BarisHasil =>
    ({ ...koran({}), ujian_id: 2, jenis_tes, skor_akhir, kategori: KATEGORI_TIU[skor_akhir], n_koran: null });

  it('nada skor tanpa merah: 1-2 rendah, 3 tengah, 4 baik, 5 baik sekali, kosong', () => {
    expect([1, 2, 3, 4, 5, null].map(nadaSkor)).toEqual(['rendah', 'rendah', 'tengah', 'baik', 'baik-sekali', 'kosong']);
  });

  it('empat aspek urut Ketahanan, Kualitas, Ketelitian, Kestabilan; null = tidak dapat dihitung (K-29)', () => {
    const a = aspekKraepelin(koran({ hasil_rinci: rinci() }));
    expect(a.map((x) => [x.nama, x.skor, x.ket])).toEqual([
      ['Ketahanan', 2, null],
      ['Kualitas', 4, null],
      ['Ketelitian', 1, null],
      ['Kestabilan', null, 'Tidak dapat dihitung'],
    ]);
  });

  it('Koran lama tanpa hasil_rinci: Ketahanan dari skor akhir, tiga aspek lain belum dihitung ulang', () => {
    const a = aspekKraepelin(koran({ hasil_rinci: null }));
    expect(a.map((x) => [x.nama, x.skor, x.ket])).toEqual([
      ['Ketahanan', 1, null],
      ['Kualitas', null, 'Belum dihitung ulang'],
      ['Ketelitian', null, 'Belum dihitung ulang'],
      ['Kestabilan', null, 'Belum dihitung ulang'],
    ]);
  });

  it('catatan perhatian: aspek Kraepelin skor 1-2, tidak lolos kewajaran, lalu TIU Kurang Sekali (urut baku; D-27 no. 5)', () => {
    const [p] = kelompokkanPeserta([
      koran({ hasil_rinci: rinci({ lolos_kewajaran: false, alasan_kewajaran: ['kualitas_rendah'] }) }),
      tiu('TIU5', 1),
    ]);
    expect(catatanPerhatian(p)).toEqual([
      { tes: 'KORAN', kelompok: 'Ketahanan Kurang', teks: 'Kinerja: Ketahanan 2 (Kurang)' },
      { tes: 'KORAN', kelompok: 'Ketelitian Kurang', teks: 'Kinerja: Ketelitian 1 (Kurang Sekali)' },
      { tes: 'KORAN', kelompok: 'Tidak lolos cek kewajaran', teks: 'Kinerja: tidak lolos cek kewajaran (Kualitas 30% atau kurang)' },
      { tes: 'TIU5', kelompok: 'Kurang Sekali', teks: 'TIU 5: 1 (Kurang Sekali)' },
    ]);
  });

  it('catatan perhatian TIU (D-27 no. 5, temuan D-29): hanya Kurang Sekali; Kurang, 3 ke atas, dan belum dihitung tidak', () => {
    const [kurangSekali] = kelompokkanPeserta([tiu('TIU5', 1), tiu('TIU6', 1)]);
    expect(catatanPerhatian(kurangSekali).map((c) => `${c.tes} ${c.kelompok}`)).toEqual(['TIU5 Kurang Sekali', 'TIU6 Kurang Sekali']);
    const [lain] = kelompokkanPeserta([tiu('TIU5', 2), { ...tiu('TIU6', 4), skor_akhir: null }]);
    expect(catatanPerhatian(lain)).toEqual([]);
    expect(catatanPerhatian(kelompokkanPeserta([tiu('TIU6', 3)])[0])).toEqual([]);
  });

  it('aturan tanda: aspek Kraepelin skor 1-2, TIU hanya skor 1; null tidak ditandai', () => {
    expect([1, 2, 3, null].map(aspekKraepelinDitandai)).toEqual([true, true, false, false]);
    expect([1, 2, 3, null].map(tiuDitandai)).toEqual([true, false, false, false]);
  });

  it('ringkasan Perlu perhatian: jumlah peserta, jumlah catatan, jumlah per tes', () => {
    const daftar = kelompokkanPeserta([
      koran({ ujian_id: 1, email: 'satu@contoh.test', hasil_rinci: rinci() }),
      koran({ ujian_id: 2, email: 'dua@contoh.test', hasil_rinci: rinci({ ketelitian: aspek(4, 'Baik') }) }),
      koran({ ujian_id: 3, email: 'tiga@contoh.test', hasil_rinci: rinci({ ketahanan: aspek(3, 'Rata-Rata'), ketelitian: aspek(5, 'Baik Sekali') }) }),
    ]);
    expect(ringkasPerhatian(daftar)).toEqual({
      peserta: 2,
      catatan: 3,
      grup: [{ tes: 'KORAN', judul: 'Kraepelin', baris: [{ label: 'Ketahanan Kurang', jumlah: 2 }, { label: 'Ketelitian Kurang', jumlah: 1 }] }],
    });
  });

  it('ringkasan Perlu perhatian: urutan tes dan aspek tetap, bukan urutan kemunculan', () => {
    const daftar = kelompokkanPeserta([
      tiu('TIU6', 1),
      koran({
        ujian_id: 2, email: 'dua@contoh.test',
        hasil_rinci: rinci({ ketahanan: aspek(4, 'Baik'), ketelitian: aspek(4, 'Baik'), lolos_kewajaran: false, alasan_kewajaran: ['interval_kosong'] }),
      }),
      koran({ ujian_id: 3, email: 'tiga@contoh.test', hasil_rinci: rinci() }),
    ]);
    expect(ringkasPerhatian(daftar).grup.map((g) => [g.judul, ...g.baris.map((b) => b.label)])).toEqual([
      ['Kraepelin', 'Ketahanan Kurang', 'Ketelitian Kurang', 'Tidak lolos cek kewajaran'],
      ['TIU 6', 'Kurang Sekali'],
    ]);
  });

  const KETENTUAN: KetentuanTes = {
    KORAN: { durasi_detik: 572, interval_detik: 26, jumlah_interval: 22, kewajaran_kualitas_maks_persen: 30 },
    TIU5: { durasi_detik: 600, jumlah_soal: 30 },
    TIU6: { durasi_detik: 600, jumlah_soal: 8, butir_per_soal: 5 },
  };

  it('Review (B-12): keterangan per tes dari ketentuan server; kosong bila server belum mengirimnya', () => {
    expect(keteranganTes(koran({}), KETENTUAN)).toBe('22 interval × 26 dtk · 572 dtk');
    expect(keteranganTes(tiu('TIU5', 4), KETENTUAN)).toBe('30 soal · 600 dtk');
    expect(keteranganTes(tiu('TIU6', 3), KETENTUAN)).toBe('8 × 5 butir · 600 dtk');
    expect(keteranganTes(koran({}), null)).toBe('');
  });

  it('Review (B-12): tuple skor Koran urut 4 aspek, "–" untuk aspek tanpa nilai', () => {
    expect(tupelSkorKoran(koran({ hasil_rinci: rinci() }))).toBe('(2, 4, 1, –)');
    expect(tupelSkorKoran(koran({ hasil_rinci: null }))).toBe('(1, –, –, –)');
  });

  it('Review (B-12): kalimat cek kewajaran lolos/tidak lolos dengan batas dari server', () => {
    expect(kalimatKewajaran(rinci(), KETENTUAN)).toEqual({
      lolos: true,
      teks: 'Cek kewajaran lolos: tidak ada interval kosong dan Kualitas Kerja di atas 30%.',
    });
    expect(kalimatKewajaran(rinci({ lolos_kewajaran: false, alasan_kewajaran: ['interval_kosong', 'kualitas_rendah'] }), KETENTUAN)).toEqual({
      lolos: false,
      teks: 'Cek kewajaran tidak lolos: ada interval kosong sebelum jawaban terakhir; Kualitas Kerja 30% atau kurang.',
    });
    expect(kalimatKewajaran(null, KETENTUAN)).toBeNull();
  });

  it('level peserta: label baku, kode tak dikenal apa adanya, baris tanpa level dibaca Operator', () => {
    expect(labelLevel('SENIOR_MANAGER')).toBe('Senior Manager');
    expect(labelLevel('LAIN')).toBe('LAIN');
    expect(kelompokkanPeserta([koran({ level: undefined })])[0].level).toBe('OPERATOR');
  });
});

describe('hasil per peserta', () => {
  const baris = (ujian_id: number, jenis_tes: JenisTes, ubah: Partial<BarisHasil>): BarisHasil => ({
    ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-11-10', jenis_tes, mode: 'KELOMPOK', email: null, nama: 'Peserta Satu',
    status: 'DIKIRIM', selesai_pada: null, jumlah_benar: 1, jumlah_salah: 0, jumlah_dijawab: 1, n_koran: null, kategori: 'Baik', skor_akhir: 4,
    ringkasan_interval: null, persetujuan_pada: null, persetujuan_versi: null,
    catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
  });

  it('serentak: nama sama di satu sesi jadi satu baris, urut baku, huruf besar dan spasi diabaikan', () => {
    const r = kelompokkanPeserta([baris(1, 'KORAN', { kategori: 'Rata-Rata' }), baris(2, 'TIU5', { nama: ' peserta  SATU ' })]);
    expect(r.length).toBe(1);
    // Urutan baku dashboard (B-12, D-19): Koran, TIU 5, TIU 6.
    expect(r[0].tes.map((t) => t.jenis_tes)).toEqual(['KORAN', 'TIU5']);
    expect(r[0].nama_sama).toBe(false);
    expect(ringkasHasil(r[0])).toBe('Koran: Rata-Rata · TIU 5: Baik');
  });

  it('serentak: dua catatan bernama sama untuk tes yang sama tidak digabung', () => {
    const r = kelompokkanPeserta([baris(1, 'TIU5', {}), baris(2, 'TIU5', {}), baris(3, 'TIU6', {})]);
    expect(r.length).toBe(3);
    expect(r.every((p) => p.nama_sama)).toBe(true);
    expect(new Set(r.map((p) => p.kunci)).size).toBe(3);
  });

  it('nama sama di sesi lain atau email berbeda tetap dua peserta', () => {
    expect(kelompokkanPeserta([baris(1, 'TIU5', {}), baris(2, 'TIU6', { sesi_id: 2 })]).length).toBe(2);
    const individu = { mode: 'INDIVIDU' as const };
    const r = kelompokkanPeserta([
      baris(1, 'TIU5', { ...individu, email: 'a@contoh.test' }),
      baris(2, 'TIU6', { ...individu, email: 'A@contoh.test' }),
      baris(3, 'TIU5', { ...individu, email: 'b@contoh.test' }),
    ]);
    expect(r.map((p) => p.tes.length)).toEqual([2, 1]);
  });

  it('serentak dengan email: nama sama tetapi email berbeda jadi dua peserta', () => {
    const r = kelompokkanPeserta([
      baris(1, 'TIU5', { email: 'satu@contoh.test' }),
      baris(2, 'TIU6', { email: 'SATU@contoh.test' }),
      baris(3, 'TIU5', { email: 'lain@contoh.test' }),
    ]);
    expect(r.map((p) => p.tes.length)).toEqual([2, 1]);
    expect(r.every((p) => !p.nama_sama)).toBe(true);
  });

  it('catatan HC: yang terakhir disimpan dipakai', () => {
    const r = kelompokkanPeserta([
      baris(1, 'TIU5', { catatan_hc: 'lama', catatan_hc_pada: '2026-11-19 09:00:00', catatan_hc_oleh: 'admin.uji' }),
      baris(2, 'TIU6', { catatan_hc: 'baru', catatan_hc_pada: '2026-11-19 10:30:00', catatan_hc_oleh: 'admin.uji' }),
    ]);
    expect(r[0].catatan).toEqual({ catatan_hc: 'baru', catatan_hc_pada: '2026-11-19 10:30:00', catatan_hc_oleh: 'admin.uji' });
    expect(kelompokkanPeserta([baris(3, 'KORAN', {})])[0].catatan.catatan_hc).toBeNull();
  });

  it('tanggal tes berbeda dicatat urut; format tanggal Indonesia', () => {
    const r = kelompokkanPeserta([baris(1, 'TIU6', { tanggal: '2026-11-11' }), baris(2, 'TIU5', {})]);
    expect(r[0].tanggal).toEqual(['2026-11-10', '2026-11-11']);
    expect(formatTanggal('2026-11-10')).toBe('10 November 2026');
    expect(formatTanggalPendek('2026-11-10')).toBe('10 Nov 2026');
  });
});

describe('sesi serentak', () => {
  it('kuota bilangan bulat 1 sampai 1000', () => {
    expect(uraiKuota('50')).toBe(50);
    expect(uraiKuota(' 1000 ')).toBe(1000);
    for (const salah of ['', '0', '1001', '2.5', '-3', 'abc', '1e2']) expect(uraiKuota(salah)).toBeNull();
  });

  it('email penerima dinormalisasi atau ditolak', () => {
    expect(uraiEmail(' Pengawas@Contoh.Test ')).toBe('pengawas@contoh.test');
    expect(uraiEmail('bukan-email')).toBeNull();
    expect(uraiEmail('a@b.test\nBcc: x@y.test')).toBeNull();
  });

  it('batang kuota dibatasi 0 sampai 100 persen', () => {
    expect(persenKuota(0, 50)).toBe(0);
    expect(persenKuota(25, 50)).toBe(50);
    expect(persenKuota(51, 50)).toBe(100);
    expect(persenKuota(1, 0)).toBe(0);
  });

  it('token ditampilkan dengan format baku', () => {
    expect(tampilToken('abcde fghjk')).toBe('ABCDE-FGHJK');
    expect(tampilToken('abcd-efgh-jkmn-pqrs-tvwx')).toBe('ABCD-EFGH-JKMN-PQRS-TVWX');
    expect(tampilToken('abcdefghjkmnpqrstvwx')).toBe('ABCD-EFGH-JKMN-PQRS-TVWX');
  });
});

describe('daftar peserta dari teks', () => {
  it('email saja atau email dengan nama, berbagai pemisah, baris kosong dilewati', () => {
    const r = uraiPeserta(' Peserta.Satu@Contoh.TEST , Peserta Satu\n\npeserta.dua@contoh.test\npeserta.tiga@contoh.test;Peserta Tiga\r\n');
    expect(r.galat).toEqual([]);
    expect(r.peserta).toEqual([
      { email: 'peserta.satu@contoh.test', nama: 'Peserta Satu' },
      { email: 'peserta.dua@contoh.test', nama: null },
      { email: 'peserta.tiga@contoh.test', nama: 'Peserta Tiga' },
    ]);
  });

  it('email tidak valid atau ganda disebut nomor barisnya', () => {
    const r = uraiPeserta('bukan-email\na@contoh.test\nA@contoh.test');
    expect(r.galat).toEqual(['Baris 1: email tidak valid', 'Baris 3: email ganda']);
    expect(r.peserta.length).toBe(1);
  });
});

describe('skala grafik 22 interval', () => {
  const kosong: Interval[] = Array.from({ length: 22 }, () => ({ dikerjakan: 0, benar: 0, salah: 0 }));

  it('batas atas kelipatan 4, minimal 4', () => {
    expect(batasAtas(0)).toBe(4);
    expect(batasAtas(13)).toBe(16);
    expect(batasAtas(16)).toBe(16);
  });

  it('22 titik dari kiri ke kanan, nilai 0 di dasar', () => {
    const s = skalaGrafik(kosong);
    expect(s.x.length).toBe(22);
    expect(s.x[0]).toBe(44);
    expect(s.x[21]).toBe(744);
    expect(s.titik.benar.every((t) => t.y === s.dasarY)).toBe(true);
    expect(s.gridY.map((g) => g.label)).toEqual([0, 1, 2, 3, 4]);
  });

  it('nilai tertinggi menyentuh garis atas', () => {
    const iv = kosong.map((x, i) => (i === 3 ? { dikerjakan: 12, benar: 10, salah: 2 } : x));
    const s = skalaGrafik(iv);
    expect(s.maks).toBe(12);
    expect(s.titik.dikerjakan[3].y).toBe(16);
    expect(s.garis.salah.split(' ').length).toBe(22);
  });
});

describe('CSV untuk Excel', () => {
  it('BOM, titik koma, CRLF, dan tanda kutip bila perlu', () => {
    const csv = buatCsv(['Nama', 'Skor'], [['Peserta; Satu', 4], ['Peserta "Dua"', null]]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿Nama;Skor\r\n"Peserta; Satu";4\r\n"Peserta ""Dua""";\r\n');
  });

  it('nilai yang tampak seperti rumus tidak dijalankan Excel', () => {
    expect(buatCsv(['x'], [['=1+1'], ['-5'], ['@a']])).toBe("﻿x\r\n'=1+1\r\n'-5\r\n'@a\r\n");
  });
});

describe('jadwal ringkas', () => {
  it('hari singkat, tanggal, bulan singkat, lalu jam', () => {
    expect(jadwalSingkat('2026-11-10', '08:00', '10:00')).toEqual(['Sel, 10 Nov', '08.00-10.00']);
  });

  it('tanggal tidak sah tetap tampil apa adanya', () => {
    expect(jadwalSingkat('', '08:00', '10:00')).toEqual(['', '08.00-10.00']);
  });

  it('token disamarkan tanpa mengubah panjang dan tanda pisah', () => {
    expect(samarkanToken('AB3C-D12K')).toBe('••••-••••');
  });
});

describe('Overview: gantt dan status per sesi (B-15)', () => {
  const j = (sesi_id: number, jenis_tes: JenisTes, waktu_buka: string, waktu_tutup: string, status: JadwalHariIni['status'], nama = `Sesi ${sesi_id}`): JadwalHariIni => ({
    sesi_id, nama_sesi: nama, jenis_tes, mode: 'INDIVIDU', jumlah_peserta: 3, kuota: null, waktu_buka, waktu_tutup, status,
  });

  it('tanggal server dan jam bertitik', () => {
    expect(formatHariTanggal('2026-12-08')).toBe('Selasa, 8 Desember 2026');
    expect(jamTitik('08:30')).toBe('08.30');
  });

  it('sumbu per jam dari jam bulat terawal sampai jam bulat terakhir; posisi bar dalam persen (prototipe)', () => {
    const g = skalaGantt([
      j(1, 'TIU5', '08:00', '11:00', 'BERJALAN'),
      j(2, 'KORAN', '09:30', '11:00', 'BERJALAN'),
      j(3, 'TIU6', '07:00', '08:00', 'SELESAI'),
    ])!;
    expect(g.tick).toEqual(['07.00', '08.00', '09.00', '10.00', '11.00']);
    expect(g.bar).toEqual([{ kiri: 25, lebar: 75 }, { kiri: 62.5, lebar: 37.5 }, { kiri: 0, lebar: 25 }]);
  });

  it('jam tidak bulat dibulatkan ke luar; rentang minimal satu jam; tanpa jadwal = null', () => {
    const g = skalaGantt([j(1, 'TIU5', '08:15', '08:45', 'BELUM_MULAI')])!;
    expect(g.tick).toEqual(['08.00', '09.00']);
    expect(g.bar).toEqual([{ kiri: 25, lebar: 50 }]);
    expect(skalaGantt([])).toBeNull();
  });

  it('rentang panjang: langkah jam membesar, paling banyak tujuh label, tetap di dalam 00.00-24.00 (B-6)', () => {
    const tick = (buka: string, tutup: string): string[] => skalaGantt([j(1, 'TIU5', buka, tutup, 'BERJALAN')])!.tick;
    expect(tick('07:00', '13:00')).toEqual(['07.00', '08.00', '09.00', '10.00', '11.00', '12.00', '13.00']);
    expect(tick('07:00', '15:30')).toEqual(['06.00', '08.00', '10.00', '12.00', '14.00', '16.00']);
    const sehari = skalaGantt([j(1, 'PAPI', '00:00', '23:59', 'BERJALAN'), j(2, 'TIU5', '06:00', '12:00', 'SELESAI')])!;
    expect(sehari.tick).toEqual(['00.00', '04.00', '08.00', '12.00', '16.00', '20.00', '24.00']);
    expect(sehari.bar[1]).toEqual({ kiri: 25, lebar: 25 });
    for (let a = 0; a < 24; a++) for (let b = a + 1; b <= 24; b++) {
      const t = tick(`${String(a).padStart(2, '0')}:00`, b === 24 ? '23:59' : `${String(b).padStart(2, '0')}:00`);
      expect(t.length).toBeLessThanOrEqual(7);
      expect(+t[0]).toBeGreaterThanOrEqual(0);
      expect(+t[0]).toBeLessThanOrEqual(a);
      expect(+t[t.length - 1]).toBeGreaterThanOrEqual(b);
      expect(+t[t.length - 1]).toBeLessThanOrEqual(24);
    }
  });

  it('urutan: jam buka, nama sesi, lalu urut baku tes', () => {
    const urut = urutJadwal([
      j(2, 'TIU6', '08:00', '09:00', 'BERJALAN', 'B'),
      j(1, 'TIU5', '08:00', '09:00', 'BERJALAN', 'A'),
      j(1, 'KORAN', '08:00', '09:00', 'BERJALAN', 'A'),
      j(3, 'KORAN', '07:00', '08:00', 'SELESAI', 'C'),
    ]);
    expect(urut.map((x) => `${x.nama_sesi}-${x.jenis_tes}`)).toEqual(['C-KORAN', 'A-KORAN', 'A-TIU5', 'B-TIU6']);
  });

  it('status per sesi: sesi multi-tes Berjalan sampai semua tesnya selesai', () => {
    expect(
      statusPerSesi([
        // Sesi 1: Koran selesai, TIU 5 belum mulai = di antara dua tes, tetap Berjalan.
        j(1, 'KORAN', '08:00', '09:00', 'SELESAI'),
        j(1, 'TIU5', '09:30', '10:30', 'BELUM_MULAI'),
        // Sesi 2: semua selesai.
        j(2, 'TIU6', '07:00', '08:00', 'SELESAI'),
        j(2, 'TIU5', '07:00', '08:00', 'SELESAI'),
        // Sesi 3: belum ada yang mulai.
        j(3, 'KORAN', '13:00', '14:00', 'BELUM_MULAI'),
      ]),
    ).toEqual({ BERJALAN: 1, SELESAI: 1, BELUM_MULAI: 1, total: 3 });
    expect(statusPerSesi([])).toEqual({ BERJALAN: 0, SELESAI: 0, BELUM_MULAI: 0, total: 0 });
  });
});
