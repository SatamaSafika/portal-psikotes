// Cetak PDF Operator (B-13): template prototipe v54 HcCetakOperator. Data DUMMY (domain contoh.test).
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { BarisHasil, HasilRinciKoran, Interval, NilaiAspek, PesertaHasil } from './admin-model';
import { LaporanPeserta } from './laporan-peserta';

const aspek = (skor: number | null, kategori: string | null): NilaiAspek => ({ nilai: skor, skor, kategori });
const RINCI: HasilRinciKoran = {
  versi_skema: 1,
  ketahanan: aspek(2, 'Kurang'),
  kualitas: aspek(4, 'Baik'),
  ketelitian: aspek(4, 'Baik'),
  kestabilan: aspek(5, 'Baik Sekali'),
  rata_rata_benar: 11,
  interval_dihitung: 22,
  lolos_kewajaran: true,
  alasan_kewajaran: [],
};
const INTERVAL: Interval[] = Array.from({ length: 22 }, () => ({ dikerjakan: 12, benar: 11, salah: 1 }));

const tes = (ujian_id: number, ubah: Partial<BarisHasil>): BarisHasil => ({
  ujian_id, sesi_id: 1, nama_sesi: 'Sesi Contoh', tanggal: '2026-12-07', jenis_tes: 'KORAN', level: 'OPERATOR', mode: 'KELOMPOK',
  email: 'satu@contoh.test', nama: 'Peserta Satu', status: 'DIKIRIM', selesai_pada: null, jumlah_benar: 240, jumlah_salah: 12,
  jumlah_dijawab: 252, n_koran: 11, kategori: 'Kurang', skor_akhir: 2, ringkasan_interval: INTERVAL, hasil_rinci: RINCI,
  persetujuan_pada: null, persetujuan_versi: null, catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
});

const PESERTA: PesertaHasil = {
  kunci: 'k1', nama: 'Peserta Satu', email: 'satu@contoh.test', level: 'OPERATOR', departemen: 'Produksi', sesi_id: 1, nama_sesi: 'Sesi Contoh',
  mode: 'KELOMPOK', tanggal: ['2026-12-07'], nama_sama: false,
  catatan: { catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null },
  tes: [
    tes(1, {}),
    tes(2, { jenis_tes: 'TIU5', kategori: 'Baik', skor_akhir: 4, ringkasan_interval: null, hasil_rinci: null, n_koran: null }),
    tes(3, { jenis_tes: 'TIU6', kategori: 'Kurang Sekali', skor_akhir: 1, ringkasan_interval: null, hasil_rinci: null, n_koran: null }),
  ],
};

describe('Cetak PDF Operator: template prototipe v54 (B-13)', () => {
  let fixture: ComponentFixture<LaporanPeserta>;

  function render(p: PesertaHasil, catatan = ''): HTMLElement {
    fixture = TestBed.createComponent(LaporanPeserta);
    fixture.componentRef.setInput('peserta', p);
    fixture.componentRef.setInput('intervalDetik', 26);
    fixture.componentRef.setInput('catatan', catatan);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  const teks = (el: Element | null): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const baris = (tabel: Element): string[][] =>
    [...tabel.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map(teks));

  it('judul, nama perusahaan hanya saat cetak (D-21), identitas tanpa email', () => {
    const akar = render(PESERTA);
    const judul = akar.querySelector('.laporan-judul')!;
    expect(teks(judul)).toBe('LAPORAN HASIL PSIKOTES SELEKSI PT BAKRIE AUTOPARTS');
    // Baris perusahaan disembunyikan di layar (.hanya-cetak), tampil di hasil cetak.
    expect(judul.querySelector('.laporan-perusahaan')!.classList).toContain('hanya-cetak');
    expect([...akar.querySelectorAll('.laporan-identitas tr')].map((tr) => [...tr.children].map(teks).join(' '))).toEqual([
      'Nama Kandidat : Peserta Satu',
      'Level : Operator',
      'Departemen : Produksi',
      'Sesi : Sesi Contoh · Serentak',
      'Tanggal : 7 Desember 2026',
    ]);
    expect(teks(akar)).not.toContain('@contoh.test');
  });

  it('Analisa Tes Kinerja: 4 aspek urut, highlight hanya baris skor 1-2, grafik gaya cetak', () => {
    const akar = render(PESERTA);
    const [kinerja, tiu] = [...akar.querySelectorAll('.laporan-bagian')];
    expect(teks(kinerja.querySelector('h3'))).toBe('Analisa Tes Kinerja');
    expect([...kinerja.querySelectorAll('thead th')].map(teks)).toEqual(['Aspek Penilaian', 'Skor', 'Kategori']);
    expect(baris(kinerja)).toEqual([
      ['Ketahanan Kerja', '2', 'Kurang'],
      ['Kualitas Kerja', '4', 'Baik'],
      ['Ketelitian Kerja', '4', 'Baik'],
      ['Kestabilan Kerja', '5', 'Baik Sekali'],
    ]);
    const tr = [...kinerja.querySelectorAll('tbody tr')];
    expect(tr.map((r) => r.classList.contains('flag'))).toEqual([true, false, false, false]);
    expect(tr[0].querySelector('td:last-child')!.classList).toContain('flagc');
    // Grafik cetak: tanpa titik, legenda di bawah dengan warna prototipe.
    const grafik = kinerja.querySelector('svg.grafik-cetak')!;
    expect(grafik.querySelectorAll('circle').length).toBe(0);
    expect([...grafik.querySelectorAll('polyline')].map((p) => p.getAttribute('stroke'))).toEqual(['#003C71', '#3E8A63', '#B4493F']);
    expect(teks(grafik)).toContain('Interval ke- (setiap 26 detik)');
    expect([...kinerja.querySelectorAll('.legenda-cetak li')].map(teks)).toEqual(['━ Dikerjakan', '━ Benar', '━ Salah']);

    expect(teks(tiu.querySelector('h3'))).toBe('Analisa Tes TIU');
    expect([...tiu.querySelectorAll('thead th')].map(teks)).toEqual(['Tes', 'Skor', 'Kategori']);
    expect(baris(tiu)).toEqual([
      ['TIU 5', '4', 'Baik'],
      ['TIU 6', '1', 'Kurang Sekali'],
    ]);
    expect([...tiu.querySelectorAll('tbody tr')].map((r) => r.classList.contains('flag'))).toEqual([false, true]);
  });

  it('highlight TIU hanya Kurang Sekali (D-27 no. 5): TIU skor 2 Kurang tidak ditandai', () => {
    const akar = render({
      ...PESERTA,
      tes: [tes(3, { jenis_tes: 'TIU6', kategori: 'Kurang', skor_akhir: 2, ringkasan_interval: null, hasil_rinci: null, n_koran: null })],
    });
    const tiu = akar.querySelector('.laporan-bagian')!;
    expect(teks(tiu.querySelector('h3'))).toBe('Analisa Tes TIU');
    expect(tiu.querySelector('tbody tr')!.classList).not.toContain('flag');
    expect(tiu.querySelector('.flagc')).toBeNull();
  });

  it('Catatan HC tercetak; kosong menjadi kotak kosong tanpa teks contoh', () => {
    let akar = render(PESERTA, 'Perlu pendampingan.\nCek ulang.');
    expect(teks(akar.querySelector('.laporan-catatan b'))).toBe('Catatan HC/Area Pengembangan');
    expect(akar.querySelector('.laporan-catatan-isi')!.textContent).toBe('Perlu pendampingan.\nCek ulang.');
    fixture.destroy();
    akar = render(PESERTA);
    expect(akar.querySelector('.laporan-catatan-isi')!.textContent).toBe('');
  });

  it('tes yang tidak diikuti dilewati; Koran lama tanpa 4 aspek tampil "—"', () => {
    const akar = render({ ...PESERTA, tes: [tes(1, { hasil_rinci: null, ringkasan_interval: null })] });
    const bagian = [...akar.querySelectorAll('.laporan-bagian')];
    expect(bagian.map((b) => teks(b.querySelector('h3')))).toEqual(['Analisa Tes Kinerja']);
    expect(baris(bagian[0])).toEqual([
      ['Ketahanan Kerja', '2', 'Kurang'],
      ['Kualitas Kerja', '—', 'Belum dihitung ulang'],
      ['Ketelitian Kerja', '—', 'Belum dihitung ulang'],
      ['Kestabilan Kerja', '—', 'Belum dihitung ulang'],
    ]);
    expect(akar.querySelector('svg')).toBeNull();

    fixture.destroy();
    const hanyaTiu = render({ ...PESERTA, tes: [PESERTA.tes[1]] });
    expect([...hanyaTiu.querySelectorAll('.laporan-bagian h3')].map(teks)).toEqual(['Analisa Tes TIU']);
  });
});
