// Review peserta di layar (prototipe v54 HcLaporan, B-12, D-19). Data DUMMY (domain contoh.test).
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { kelompokkanPeserta } from './admin-alat';
import type { BarisHasil, HasilRinciKoran, KetentuanTes, NilaiAspek, PesertaHasil } from './admin-model';
import { WARNA_GRAFIK } from './grafik-interval';
import { ReviewPeserta } from './review-peserta';

const aspek = (skor: number | null, kategori: string | null): NilaiAspek => ({ nilai: skor, skor, kategori });
const RINCI: HasilRinciKoran = {
  versi_skema: 1,
  ketahanan: aspek(2, 'Kurang'),
  kualitas: aspek(4, 'Baik'),
  ketelitian: aspek(4, 'Baik'),
  kestabilan: aspek(null, null),
  rata_rata_benar: 11,
  interval_dihitung: 1,
  lolos_kewajaran: true,
  alasan_kewajaran: [],
};
const KETENTUAN: KetentuanTes = {
  KORAN: { durasi_detik: 572, interval_detik: 26, jumlah_interval: 22, kewajaran_kualitas_maks_persen: 30 },
  TIU5: { durasi_detik: 600, jumlah_soal: 30 },
  TIU6: { durasi_detik: 600, jumlah_soal: 8, butir_per_soal: 5 },
};
const baris = (ujian_id: number, ubah: Partial<BarisHasil>): BarisHasil => ({
  ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-12-07', jenis_tes: 'KORAN', level: 'OPERATOR', mode: 'KELOMPOK',
  email: 'satu@contoh.test', nama: 'Peserta Satu', status: 'DIKIRIM', selesai_pada: null, jumlah_benar: 240, jumlah_salah: 12,
  jumlah_dijawab: 252, n_koran: 11, kategori: 'Kurang', skor_akhir: 2, ringkasan_interval: null, hasil_rinci: RINCI,
  persetujuan_pada: null, persetujuan_versi: null, catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
});

describe('Review peserta (B-12)', () => {
  let fixture: ComponentFixture<ReviewPeserta>;

  function buka(peserta: PesertaHasil, ketentuan: KetentuanTes | null = KETENTUAN): void {
    fixture = TestBed.createComponent(ReviewPeserta);
    fixture.componentRef.setInput('peserta', peserta);
    fixture.componentRef.setInput('intervalDetik', 26);
    fixture.componentRef.setInput('ketentuan', ketentuan);
    fixture.detectChanges();
  }

  const akar = (): HTMLElement => fixture.nativeElement;
  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const barisTabel = (i: number): string[][] =>
    [...akar().querySelectorAll('.tabel-review')[i].querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(teks));

  // TIU 5 sengaja di depan: urutan tampil tetap baku (Koran dulu) karena mengikuti DAFTAR_TES.
  const peserta = (): PesertaHasil =>
    kelompokkanPeserta([
      baris(2, { jenis_tes: 'TIU5', jumlah_benar: 22, jumlah_salah: 8, jumlah_dijawab: 30, kategori: 'Baik', skor_akhir: 4, n_koran: null, hasil_rinci: null }),
      baris(1, {}),
    ])[0];

  it('identitas: nama, level, departemen, sesi dengan mode, tanggal; baris lama tanpa departemen = —', () => {
    buka(peserta());
    expect([...akar().querySelectorAll('.identitas-review > div')].map(teks)).toEqual([
      'Nama Peserta Satu', 'Level Operator', 'Departemen —', 'Sesi Sesi Uji · Serentak', 'Tanggal 7 Desember 2026',
    ]);
  });

  it('departemen berbeda antartes ditampilkan semua, digabung " / " (B-16)', () => {
    buka(kelompokkanPeserta([
      baris(2, { jenis_tes: 'TIU5', departemen: 'Gudang', hasil_rinci: null }),
      baris(1, { departemen: 'Produksi' }),
    ])[0]);
    expect(teks(akar().querySelectorAll('.identitas-review > div')[2])).toBe('Departemen Produksi / Gudang');
  });

  it('Hasil per tes urut baku, keterangan dari server, skor Koran berupa empat angka', () => {
    buka(peserta());
    expect(barisTabel(0)).toEqual([
      ['Koran', '240', '12', '252', '22 interval × 26 dtk · 572 dtk', '(2, 4, 4, –) Ketahanan · Kualitas · Ketelitian · Kestabilan'],
      ['TIU 5', '22', '8', '30', '30 soal · 600 dtk', '4 Baik'],
    ]);
  });

  it('Analisa Tes Kinerja: 4 aspek "Kerja", aspek tanpa nilai tidak dapat dihitung, kalimat kewajaran', () => {
    buka(peserta());
    expect(barisTabel(1)).toEqual([
      ['Ketahanan Kerja', '2', 'Kurang'],
      ['Kualitas Kerja', '4', 'Baik'],
      ['Ketelitian Kerja', '4', 'Baik'],
      ['Kestabilan Kerja', '–', 'Tidak dapat dihitung'],
    ]);
    const kalimat = akar().querySelector('.kalimat-kewajaran')!;
    expect(teks(kalimat)).toBe('Cek kewajaran lolos: tidak ada interval kosong dan Kualitas Kerja di atas 30%.');
    expect(kalimat.classList).not.toContain('tidak-lolos');
    // Tanpa merah (K-21): kategori memakai nada chip, bukan data-skor.
    expect(akar().querySelector('[data-skor]')).toBeNull();
  });

  it('Koran lama tanpa empat aspek: penjelasan, tanpa kalimat kewajaran; tanpa ketentuan: keterangan kosong', () => {
    buka(kelompokkanPeserta([baris(1, { hasil_rinci: null })])[0], null);
    expect(akar().querySelector('.kalimat-kewajaran')).toBeNull();
    expect(teks(akar().querySelector('.analisa-kinerja'))).toContain('Analisa empat aspek belum tersedia');
    expect(barisTabel(0)[0][4]).toBe('');
  });

  it('B-1: semua tabel Review di dalam wadah bergulir', () => {
    buka(peserta());
    const tabel = [...akar().querySelectorAll('.tabel-review')];
    expect(tabel.length).toBe(2);
    expect(tabel.every((t) => t.parentElement!.classList.contains('tabel-gulir'))).toBe(true);
  });

  it('H-6: warna grafik di layar sama dengan Cetak PDF (D-36 no. 3), legenda dan garis sewarna', () => {
    const iv = Array.from({ length: 22 }, () => ({ dikerjakan: 12, benar: 11, salah: 1 }));
    buka(kelompokkanPeserta([baris(1, { ringkasan_interval: iv })])[0]);
    const garis = [...akar().querySelectorAll('svg.grafik polyline')].map((g) => g.getAttribute('stroke'));
    expect(garis).toEqual(['#003C71', '#3E8A63', '#B4493F']);
    expect(Object.values(WARNA_GRAFIK)).toEqual(garis);
    expect([...akar().querySelectorAll('.legenda-cetak li')].map((l) => teks(l).replace('━', '').trim())).toEqual(['Dikerjakan', 'Benar', 'Salah']);
  });

  it('Foreman ke atas: tanpa Hasil per tes, info di atas, grafik di kartu Kinerja, tombol Ekspor Excel, catatan waktu habis', () => {
    const iv = Array.from({ length: 22 }, () => ({ dikerjakan: 12, benar: 11, salah: 1 }));
    buka(kelompokkanPeserta([baris(1, { level: 'FOREMAN', status: 'WAKTU_HABIS', ringkasan_interval: iv })])[0]);
    expect([...akar().querySelectorAll('h2')].map(teks)).toEqual(['Analisa Tes Kinerja', 'Catatan HC / area pengembangan']);
    expect(akar().querySelector('.identitas-review')!.nextElementSibling!.classList).toContain('kotak-info');
    expect(akar().querySelectorAll('.kotak-info').length).toBe(1);
    const kinerja = akar().querySelector('.analisa-kinerja')!;
    expect(kinerja.querySelector('svg.grafik')).not.toBeNull();
    expect(teks(kinerja)).toContain('Terkirim otomatis karena waktu habis.');
    expect(teks(kinerja.querySelector('app-catatan'))).toContain('Benar 240, salah 12, dikerjakan 252.');
    const dipancar: string[] = [];
    fixture.componentInstance.ekspor.subscribe(() => dipancar.push('ekspor'));
    [...akar().querySelectorAll<HTMLButtonElement>('.kepala-review button')].find((b) => teks(b) === 'Ekspor Excel')!.click();
    expect(dipancar).toEqual(['ekspor']);
  });

  it('level lain yang punya TIU tetap mendapat Hasil per tes: skornya tidak boleh hilang', () => {
    buka(kelompokkanPeserta([baris(2, { level: 'FOREMAN', jenis_tes: 'TIU5', kategori: 'Baik', skor_akhir: 4, hasil_rinci: null })])[0]);
    expect(barisTabel(0)[0]).toContain('4 Baik');
  });

  it('peserta tanpa Koran: tidak ada Analisa Tes Kinerja; tombol memancarkan aksi', () => {
    buka(kelompokkanPeserta([baris(2, { jenis_tes: 'TIU6', kategori: 'Baik', skor_akhir: 4, hasil_rinci: null })])[0]);
    expect(akar().querySelector('.analisa-kinerja')).toBeNull();
    const dipancar: string[] = [];
    fixture.componentInstance.cetak.subscribe(() => dipancar.push('cetak'));
    fixture.componentInstance.detail.subscribe(() => dipancar.push('detail'));
    fixture.componentInstance.kembali.subscribe(() => dipancar.push('kembali'));
    akar().querySelectorAll<HTMLButtonElement>('.kepala-review button').forEach((b) => b.click());
    expect(dipancar).toEqual(['cetak', 'detail', 'kembali']);
  });
});
