// Data DUMMY (domain contoh.test).
import type { BarisHasil, HasilRinciKoran, NilaiAspek } from './admin-model';
import { kelompokkanPeserta } from './admin-alat';
import { lembarLaporan } from './laporan-excel';
import { buatXlsx, buatZip, crc32, escXml, lebarKolom, namaKolom, namaLembar, seriTanggal, sorot, type Lembar, type Nilai } from './xlsx';

const teks = (b: Uint8Array): string => new TextDecoder().decode(b);

/** Ambil isi berkas dari ZIP tanpa kompresi buatan buatZip. */
function bacaZip(zip: Uint8Array): Map<string, string> {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const hasil = new Map<string, string>();
  for (let i = 0; v.getUint32(i, true) === 0x04034b50; ) {
    const ukuran = v.getUint32(i + 18, true);
    const panjangNama = v.getUint16(i + 26, true);
    const nama = teks(zip.subarray(i + 30, i + 30 + panjangNama));
    hasil.set(nama, teks(zip.subarray(i + 30 + panjangNama, i + 30 + panjangNama + ukuran)));
    i += 30 + panjangNama + ukuran;
  }
  return hasil;
}

describe('xlsx: bagian dasar', () => {
  it('CRC32 sesuai nilai baku', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('nama kolom, nama lembar, escape XML', () => {
    expect([0, 25, 26, 27, 701, 702].map(namaKolom)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
    expect(namaLembar('Tes Koran / Kraepelin [x]')).toBe('Tes Koran   Kraepelin  x');
    expect(namaLembar('x'.repeat(40)).length).toBe(31);
    expect(escXml('<a & "b">\u0001')).toBe('&lt;a &amp; &quot;b&quot;&gt;');
  });

  it('tanggal menjadi nomor seri Excel tanpa zona waktu', () => {
    expect(seriTanggal('1900-03-01')).toBe(61);
    expect(seriTanggal('2026-11-10')).toBe(46336);
    expect(seriTanggal('2026-11-10 12:00:00')).toBe(46336.5);
    expect(seriTanggal('bukan tanggal')).toBeNull();
  });

  it('ZIP: tanda tangan, jumlah berkas, isi utuh', () => {
    const zip = buatZip([{ nama: 'a.txt', isi: new TextEncoder().encode('halo') }]);
    expect(new DataView(zip.buffer).getUint32(0, true)).toBe(0x04034b50);
    expect(bacaZip(zip).get('a.txt')).toBe('halo');
  });
});

describe('xlsx: workbook', () => {
  const lembar = [
    {
      nama: 'Uji',
      kolom: [{ judul: 'Nama' }, { judul: 'Tanggal', jenis: 'tanggal' as const }, { judul: 'Skor', jenis: 'angka' as const }],
      baris: [
        ['=SUM(A1)', '2026-11-10', 4],
        ['Peserta <Dua>', null, null],
      ],
    },
  ];
  const isi = bacaZip(buatXlsx(lembar));
  const sheet = isi.get('xl/worksheets/sheet1.xml')!;

  it('memuat bagian wajib workbook', () => {
    for (const b of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml']) {
      expect(isi.has(b)).toBe(true);
    }
  });

  it('judul beku, AutoFilter, tanggal dan angka bertipe', () => {
    expect(sheet).toContain('state="frozen"');
    expect(sheet).toContain('<autoFilter ref="A1:C3"/>');
    expect(sheet).toContain('<c r="B2" s="2"><v>46336</v></c>');
    expect(sheet).toContain('<c r="C2" s="4"><v>4</v></c>');
  });

  it('teks berawalan = disimpan sebagai teks, bukan rumus; karakter XML di-escape', () => {
    expect(sheet).toContain('<t xml:space="preserve">=SUM(A1)</t>');
    expect(sheet).not.toContain('<f>');
    expect(sheet).toContain('Peserta &lt;Dua&gt;');
  });

  it('lebar kolom mengikuti isi terpanjang, dibatasi', () => {
    // "Peserta <Dua>" 13 + 2; tanggal 12 + 2; minimal 10.
    expect(lebarKolom(lembar[0])).toEqual([15, 14, 10]);
  });
});

describe('isi laporan Excel: Kraepelin 4 aspek, Perlu perhatian, highlight (B-14, D-35)', () => {
  const merah = (v: Nilai): boolean => typeof v === 'object' && v !== null;
  const isi = (v: Nilai): unknown => (typeof v === 'object' && v !== null ? v.nilai : v);
  const aspek = (skor: number | null, kategori: string | null): NilaiAspek => ({ nilai: skor, skor, kategori });
  const rinci = (ubah: Partial<HasilRinciKoran> = {}): HasilRinciKoran => ({
    versi_skema: 1, ketahanan: aspek(2, 'Kurang'), kualitas: aspek(4, 'Baik'), ketelitian: aspek(1, 'Kurang Sekali'),
    kestabilan: aspek(null, null), rata_rata_benar: 10, interval_dihitung: 22, lolos_kewajaran: true, alasan_kewajaran: [], ...ubah,
  });
  const baris = (ujian_id: number, ubah: Partial<BarisHasil>): BarisHasil => ({
    ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-12-14', jenis_tes: 'KORAN', mode: 'INDIVIDU', email: 'satu@contoh.test',
    nama: 'Peserta Satu', status: 'DIKIRIM', selesai_pada: '2026-12-14 09:00:00', jumlah_benar: 240, jumlah_salah: 10,
    jumlah_dijawab: 250, n_koran: 11, kategori: 'Kurang', skor_akhir: 2, ringkasan_interval: null,
    persetujuan_pada: null, persetujuan_versi: null, catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
  });
  const ket = { waktu: '2026-12-14 10:00:00', jenis: '' as const, sesi: '', tanggal: '' };
  const tidakLolos = rinci({ lolos_kewajaran: false, alasan_kewajaran: ['interval_kosong'] });
  const satu = kelompokkanPeserta([
    baris(1, { hasil_rinci: tidakLolos }),
    baris(2, { jenis_tes: 'TIU5', kategori: 'Kurang Sekali', skor_akhir: 1, n_koran: null }),
    baris(3, { jenis_tes: 'TIU6', kategori: 'Kurang', skor_akhir: 2, n_koran: null }),
  ]);
  const ASPEK = ['Ketahanan Skor', 'Ketahanan Kategori', 'Kualitas Skor', 'Kualitas Kategori', 'Ketelitian Skor', 'Ketelitian Kategori', 'Kestabilan Skor', 'Kestabilan Kategori', 'Cek kewajaran'];

  it('rekap: Koran Benar dan N, lalu tepat 4 aspek dan Cek kewajaran, tanpa skor tunggal lama (D-39)', () => {
    const [rekap] = lembarLaporan(satu, ket);
    const judul = rekap.kolom.map((k) => k.judul);
    expect(judul.filter((x) => x.startsWith('Koran '))).toEqual(['Koran Benar', 'Koran N', ...ASPEK.map((x) => `Koran ${x}`)]);
    expect(judul[judul.indexOf('Koran Cek kewajaran') + 1]).toBe('Papikostik Kecocokan');
    expect(judul.slice(-3)).toEqual(['Perlu perhatian', 'Catatan', 'Catatan HC']);
  });

  it('rekap: Catatan HC yang tersimpan ikut diekspor sebagai teks biasa; kosong bila belum ada', () => {
    const catatan = '=1+1 perlu wawancara\nbaris kedua';
    const orang = kelompokkanPeserta([
      baris(1, { catatan_hc: catatan, catatan_hc_pada: '2026-12-14 10:00:00', catatan_hc_oleh: 'admin.uji' }),
      baris(2, { email: 'dua@contoh.test', nama: 'Peserta Dua' }),
    ]);
    const l = lembarLaporan(orang, ket);
    const i = l[0].kolom.findIndex((k) => k.judul === 'Catatan HC');
    const perNama = new Map(l[0].baris.map((b) => [b[0], b[i]]));
    expect(perNama.get('Peserta Satu')).toBe(catatan);
    expect(perNama.get('Peserta Dua')).toBeNull();
    const sheet = bacaZip(buatXlsx(l)).get('xl/worksheets/sheet1.xml')!;
    expect(sheet).toContain(`<t xml:space="preserve">${catatan}</t>`);
    expect(sheet).not.toContain('<f>');
  });

  it('rekap: nilai aspek, kewajaran jujur, highlight sesuai aturan tanda; Perlu perhatian sama dengan halaman Hasil', () => {
    const [rekap] = lembarLaporan(satu, ket);
    const b = rekap.baris[0];
    const v = (judul: string): Nilai => b[rekap.kolom.findIndex((k) => k.judul === judul)];
    // Ketahanan skor 2: disorot. Kualitas 4: tidak. Ketelitian 1: disorot. Kestabilan tidak dapat dihitung.
    expect([isi(v('Koran Ketahanan Skor')), merah(v('Koran Ketahanan Skor')), isi(v('Koran Ketahanan Kategori')), merah(v('Koran Ketahanan Kategori'))]).toEqual([
      2, true, 'Kurang', true,
    ]);
    expect([isi(v('Koran Kualitas Skor')), merah(v('Koran Kualitas Skor')), isi(v('Koran Kualitas Kategori'))]).toEqual([4, false, 'Baik']);
    expect([isi(v('Koran Ketelitian Skor')), merah(v('Koran Ketelitian Kategori'))]).toEqual([1, true]);
    expect([isi(v('Koran Kestabilan Skor')), isi(v('Koran Kestabilan Kategori')), merah(v('Koran Kestabilan Kategori'))]).toEqual([
      null, 'Tidak dapat dihitung', false,
    ]);
    expect(merah(v('Koran Cek kewajaran'))).toBe(true);
    expect(isi(v('Koran Cek kewajaran'))).toBe('Cek kewajaran tidak lolos: ada interval kosong sebelum jawaban terakhir.');
    // TIU: hanya Kurang Sekali yang disorot (D-27 no. 5).
    expect([merah(v('TIU 5 Kategori')), merah(v('TIU 5 Skor akhir')), merah(v('TIU 6 Kategori')), merah(v('TIU 6 Skor akhir'))]).toEqual([
      true, true, false, false,
    ]);
    expect(v('Perlu perhatian')).toBe(
      'Kinerja: Ketahanan 2 (Kurang); Kinerja: Ketelitian 1 (Kurang Sekali); ' +
        'Kinerja: tidak lolos cek kewajaran (ada interval kosong); TIU 5: 1 (Kurang Sekali)',
    );
  });

  it('Koran lama tanpa hasil rinci: "Belum dihitung ulang", tidak dianggap lolos dan tidak disorot', () => {
    const [rekap] = lembarLaporan(kelompokkanPeserta([baris(1, { kategori: 'Baik', skor_akhir: 4, hasil_rinci: null })]), ket);
    const v = (judul: string): Nilai => rekap.baris[0][rekap.kolom.findIndex((k) => k.judul === judul)];
    expect([v('Koran Ketahanan Skor'), v('Koran Ketahanan Kategori')]).toEqual([4, 'Baik']);
    expect([v('Koran Kualitas Skor'), v('Koran Kualitas Kategori'), v('Koran Cek kewajaran')]).toEqual([null, 'Belum dihitung ulang', 'Belum dihitung ulang']);
    expect(v('Perlu perhatian')).toBe('');
  });

  it('peserta tanpa Koran: kolom aspek kosong, panjang baris tetap', () => {
    const [rekap] = lembarLaporan(kelompokkanPeserta([baris(2, { jenis_tes: 'TIU5', kategori: 'Baik', skor_akhir: 4, n_koran: null })]), ket);
    const i = rekap.kolom.findIndex((k) => k.judul === 'Koran Ketahanan Skor');
    expect(rekap.baris[0].slice(i, i + 9)).toEqual(Array(9).fill(undefined));
    expect(rekap.baris[0].length).toBe(rekap.kolom.length);
  });

  it('Koran belum dihitung: Ketahanan tertulis "Belum dihitung", bukan 0 atau sel kosong', () => {
    const l = lembarLaporan(kelompokkanPeserta([baris(1, { kategori: null, skor_akhir: null, n_koran: null, hasil_rinci: null })]), ket);
    for (const [lembar, awalan] of [[l[0], 'Koran '], [l[1], '']] as const) {
      const v = (judul: string): Nilai => lembar.baris[0][lembar.kolom.findIndex((k) => k.judul === `${awalan}${judul}`)];
      expect([v('Ketahanan Skor'), v('Ketahanan Kategori')]).toEqual([null, 'Belum dihitung']);
    }
  });

  it('lembar Koran: N, 4 aspek, Cek kewajaran, lalu Persetujuan; lembar TIU tanpa kolom aspek', () => {
    const l = lembarLaporan(satu, ket);
    const koran = l.find((x) => x.nama === 'Tes Koran - Kraepelin')!;
    const judul = koran.kolom.map((k) => k.judul);
    const i = judul.indexOf('Ketahanan Skor');
    expect(judul.slice(i - 1, i + 10)).toEqual(['N (benar / 22)', ...ASPEK, 'Persetujuan']);
    expect(judul).not.toContain('Skor akhir');
    expect(judul).not.toContain('Kategori');
    expect(koran.baris[0].length).toBe(judul.length);
    expect(merah(koran.baris[0][i])).toBe(true);
    const tiu6 = l.find((x) => x.nama === 'TIU 6')!;
    expect(tiu6.kolom.some((k) => k.judul.includes('Kualitas'))).toBe(false);
    expect(merah(tiu6.baris[0][tiu6.kolom.findIndex((k) => k.judul === 'Kategori')])).toBe(false);
    const tiu5 = l.find((x) => x.nama === 'TIU 5')!;
    expect(merah(tiu5.baris[0][tiu5.kolom.findIndex((k) => k.judul === 'Kategori')])).toBe(true);
  });

  it('Keterangan menjelaskan Kraepelin dan highlight', () => {
    const k = lembarLaporan(satu, ket).at(-1)!;
    const label = k.baris.map((b) => b[0]);
    expect(label).toContain('Kraepelin');
    expect(label).toContain('Highlight dan Perlu perhatian');
  });

  it('workbook lengkap tetap bisa dibuat dan sel merah memakai gaya sorot', () => {
    const sheet = bacaZip(buatXlsx(lembarLaporan(satu, ket))).get('xl/worksheets/sheet1.xml')!;
    expect(sheet).toMatch(/s="5"><is><t xml:space="preserve">Kurang Sekali<\/t>/);
    expect(sheet).toMatch(/s="8"><v>1<\/v>/);
  });
});

describe('xlsx: sel ber-highlight (B-14, D-35)', () => {
  const lembar: Lembar[] = [
    {
      nama: 'Sorot',
      kolom: [
        { judul: 'Kategori' },
        { judul: 'Skor', jenis: 'angka' },
        { judul: 'Tanggal', jenis: 'tanggal' },
        { judul: 'Waktu', jenis: 'tanggal-jam' },
      ],
      baris: [
        [sorot('Kurang Sekali'), sorot(1), sorot('2026-11-10'), sorot('2026-11-10 12:00:00')],
        [sorot('Baik', false), 4, sorot(null), sorot('=1+1')],
      ],
    },
  ];
  const isi = bacaZip(buatXlsx(lembar));
  const sheet = isi.get('xl/worksheets/sheet1.xml')!;
  const gaya = isi.get('xl/styles.xml')!;

  it('teks, angka, tanggal, tanggal-jam memakai gaya sorot 5-8 dengan format tetap', () => {
    expect(sheet).toContain('<c r="A2" t="inlineStr" s="5"><is><t xml:space="preserve">Kurang Sekali</t></is></c>');
    expect(sheet).toContain('<c r="B2" s="8"><v>1</v></c>');
    expect(sheet).toContain('<c r="C2" s="6"><v>46336</v></c>');
    expect(sheet).toContain('<c r="D2" s="7"><v>46336.5</v></c>');
  });

  it('sorot(x, false) = sel biasa; sel kosong tetap kosong; teks tersorot tetap bukan rumus', () => {
    expect(sheet).toContain('<c r="A3" t="inlineStr"><is><t xml:space="preserve">Baik</t></is></c>');
    expect(sheet).toContain('<c r="B3" s="4"><v>4</v></c>');
    expect(sheet).not.toContain('r="C3"');
    expect(sheet).toContain('<c r="D3" t="inlineStr" s="5"><is><t xml:space="preserve">=1+1</t></is></c>');
    expect(sheet).not.toContain('<f>');
  });

  it('styles.xml: jumlah gaya cocok, warna sama dengan highlight PDF', () => {
    const jumlah = (tag: string) => Number(new RegExp(`<${tag} count="([0-9]+)"`).exec(gaya)![1]);
    const xf = gaya.slice(gaya.indexOf('<cellXfs'), gaya.indexOf('</cellXfs>'));
    expect((xf.match(/<xf /g) ?? []).length).toBe(jumlah('cellXfs'));
    expect(jumlah('cellXfs')).toBe(13);
    expect((gaya.match(/<numFmt /g) ?? []).length).toBe(jumlah('numFmts'));
    expect(gaya).toContain('<numFmt numFmtId="166" formatCode="0.0"/>');
    expect(gaya).toContain('<numFmt numFmtId="167" formatCode="0.00"/>');
    expect((gaya.match(/<font>/g) ?? []).length).toBe(jumlah('fonts'));
    expect((gaya.match(/<fill>/g) ?? []).length).toBe(jumlah('fills'));
    expect(gaya).toContain('<b/><sz val="11"/><color rgb="FFA9443A"/>');
    expect(gaya).toContain('<fgColor rgb="FFFDE2E1"/>');
  });

  it('lebar kolom membaca isi sel tersorot', () => {
    // "Kurang Sekali" 13 + 2.
    expect(lebarKolom(lembar[0])[0]).toBe(15);
  });
});

describe('isi laporan Excel', () => {
  const baris = (ujian_id: number, jenis_tes: BarisHasil['jenis_tes'], ubah: Partial<BarisHasil>): BarisHasil => ({
    ujian_id, sesi_id: 1, nama_sesi: 'Sesi Uji', tanggal: '2026-11-10', jenis_tes, mode: 'INDIVIDU', email: 'satu@contoh.test',
    nama: 'Peserta Satu', status: 'DIKIRIM', selesai_pada: '2026-11-10 09:00:00', jumlah_benar: 22, jumlah_salah: 8,
    jumlah_dijawab: 30, n_koran: null, kategori: 'Baik', skor_akhir: 4, ringkasan_interval: null,
    persetujuan_pada: '2026-11-10 08:50:00', persetujuan_versi: '2026-11-04',
    catatan_hc: null, catatan_hc_pada: null, catatan_hc_oleh: null, ...ubah,
  });
  const peserta = kelompokkanPeserta([
    baris(1, 'TIU5', {}),
    baris(2, 'KORAN', { jumlah_benar: 252, jumlah_salah: 12, jumlah_dijawab: 264, n_koran: 11, kategori: 'Rata-Rata', skor_akhir: 3, status: 'WAKTU_HABIS' }),
  ]);
  const ket = { waktu: '2026-11-10 10:00:00', jenis: '' as const, sesi: '', tanggal: '' };

  it('rekap satu baris per peserta, detail hanya jenis yang ada, plus keterangan', () => {
    const l = lembarLaporan(peserta, ket);
    // Lembar per tes urut baku (B-12, D-19): Koran dulu.
    expect(l.map((x) => x.nama)).toEqual(['Rekap Peserta', 'Tes Koran - Kraepelin', 'TIU 5', 'Keterangan']);
    const rekap = l[0];
    expect(rekap.baris.length).toBe(1);
    const nilai = (judul: string) => rekap.baris[0][rekap.kolom.findIndex((k) => k.judul === judul)];
    expect(nilai('TIU 5 Kategori')).toBe('Baik');
    expect(nilai('TIU 6 Benar')).toBeUndefined();
    expect(nilai('Koran N')).toBe(11);
    expect(nilai('Catatan')).toBe('Waktu habis: Tes Koran / Kraepelin');
  });

  it('filter jenis tes: hanya lembar detail jenis itu', () => {
    const l = lembarLaporan(peserta, { ...ket, jenis: 'KORAN' });
    expect(l.map((x) => x.nama)).toEqual(['Rekap Peserta', 'Tes Koran - Kraepelin', 'Keterangan']);
    expect(l[1].kolom.some((k) => k.judul.startsWith('N'))).toBe(true);
    const kol = (judul: string) => l[1].kolom.findIndex((k) => k.judul === judul);
    expect(l[1].baris[0][kol('Status')]).toBe('Selesai (waktu habis)');
  });

  it('Departemen setelah Email di rekap dan lembar tes (B-16): unik digabung, per tes, "—" untuk baris lama', () => {
    const p = kelompokkanPeserta([
      baris(1, 'TIU5', { departemen: '  Produksi ' }),
      baris(2, 'KORAN', { departemen: 'produksi' }),
      baris(3, 'TIU6', { departemen: 'Gudang' }),
    ]);
    const l = lembarLaporan(p, ket);
    for (const x of l.slice(0, -1)) expect(x.kolom.map((k) => k.judul).slice(0, 3)).toEqual(['Nama', 'Email', 'Departemen']);
    // Koran dulu menurut urutan baku, jadi ejaan Koran yang dipakai; TIU 5 sama tanpa beda huruf besar/kecil.
    expect(l[0].baris[0][2]).toBe('produksi / Gudang');
    expect(l.find((x) => x.nama === 'TIU 5')!.baris[0][2]).toBe('Produksi');
    const lama = lembarLaporan(kelompokkanPeserta([baris(1, 'TIU5', {})]), ket);
    expect(lama[0].baris[0][2]).toBe('—');
    expect(lama[1].baris[0][2]).toBe('—');
  });
});

// X-1 (D-36 no. 4): kolom persen satu desimal; nilai sel tetap angka asli, teks tetap teks.
describe('xlsx: kolom persen', () => {
  const lembar: Lembar[] = [
    {
      nama: 'Persen',
      kolom: [{ judul: 'Persentase (%)', jenis: 'persen' }, { judul: 'Skor', jenis: 'angka' }, { judul: 'Nilai akhir (%)', jenis: 'persen-2' }],
      baris: [[37.5, 4, 73.61], [sorot(12.25), 1, sorot(50)], ['Hasil tidak valid', null, null]],
    },
  ];
  const sheet = bacaZip(buatXlsx(lembar)).get('xl/worksheets/sheet1.xml')!;

  it('angka di kolom persen memakai gaya 9 (sorot 10), kolom angka tetap gaya 4', () => {
    expect(sheet).toContain('<c r="A2" s="9"><v>37.5</v></c>');
    expect(sheet).toContain('<c r="B2" s="4"><v>4</v></c>');
    expect(sheet).toContain('<c r="A3" s="10"><v>12.25</v></c>');
    expect(sheet).toContain('<c r="A4" t="inlineStr"><is><t xml:space="preserve">Hasil tidak valid</t></is></c>');
  });

  it('kolom persen-2 memakai gaya 11 (sorot 12)', () => {
    expect(sheet).toContain('<c r="C2" s="11"><v>73.61</v></c>');
    expect(sheet).toContain('<c r="C3" s="12"><v>50</v></c>');
  });
});
