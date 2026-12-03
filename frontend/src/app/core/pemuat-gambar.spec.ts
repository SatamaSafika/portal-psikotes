import { PemuatGambar } from './pemuat-gambar';

/** Pengambil palsu: setiap panggilan menunggu sampai diselesaikan manual. */
function pengambilManual() {
  const tunggu = new Map<string, { selesai: () => void; gagal: () => void }>();
  const urutan: string[] = [];
  const ambil = (nama: string) =>
    new Promise<Blob>((ok, tolak) => {
      urutan.push(nama);
      tunggu.set(nama, { selesai: () => ok(new Blob([nama])), gagal: () => tolak(new Error('jaringan')) });
    });
  return { ambil, tunggu, urutan };
}

const opsiUji = { buatUrl: (b: Blob) => `blob:${b.size}`, lepasUrl: vi.fn(), jedaUlangMs: 10 };

describe('pemuat gambar soal', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('mengunduh berurutan dengan batas paralel, gambar terdepan lebih dulu', async () => {
    const p = pengambilManual();
    const g = new PemuatGambar(p.ambil, { ...opsiUji, paralel: 2 });
    g.muat(['a', 'b', 'c', 'd']);
    expect(p.urutan).toEqual(['a', 'b']);
    expect(g.status('a')).toBe('memuat');
    expect(g.url('a')).toBeNull();

    p.tunggu.get('a')!.selesai();
    await vi.advanceTimersByTimeAsync(0);
    expect(g.status('a')).toBe('siap');
    expect(g.url('a')).toBe('blob:1');
    expect(p.urutan).toEqual(['a', 'b', 'c']);
  });

  it('dahulukan memindahkan gambar soal yang dibuka ke depan antrean', async () => {
    const p = pengambilManual();
    const g = new PemuatGambar(p.ambil, { ...opsiUji, paralel: 1 });
    g.muat(['a', 'b', 'c', 'd']);
    g.dahulukan('d');
    p.tunggu.get('a')!.selesai();
    await vi.advanceTimersByTimeAsync(0);
    expect(p.urutan).toEqual(['a', 'd']);
  });

  it('tidak mengunduh gambar yang sama dua kali', async () => {
    const p = pengambilManual();
    const g = new PemuatGambar(p.ambil, { ...opsiUji, paralel: 4 });
    g.muat(['a', 'a', 'b']);
    g.muat(['b']);
    g.dahulukan('a');
    expect(p.urutan).toEqual(['a', 'b']);
  });

  it('mencoba lagi, lalu berstatus gagal; ulangi() mengunduh kembali', async () => {
    const p = pengambilManual();
    const g = new PemuatGambar(p.ambil, { ...opsiUji, percobaan: 2 });
    g.muat(['a']);
    p.tunggu.get('a')!.gagal();
    await vi.advanceTimersByTimeAsync(10);
    expect(p.urutan).toEqual(['a', 'a']);
    p.tunggu.get('a')!.gagal();
    await vi.advanceTimersByTimeAsync(0);
    expect(g.status('a')).toBe('gagal');

    g.ulangi('a');
    expect(g.status('a')).toBe('memuat');
    p.tunggu.get('a')!.selesai();
    await vi.advanceTimersByTimeAsync(0);
    expect(g.status('a')).toBe('siap');
  });

  it('tutup() melepas URL blob dan menghentikan antrean', async () => {
    const lepas = vi.fn();
    const p = pengambilManual();
    const g = new PemuatGambar(p.ambil, { ...opsiUji, lepasUrl: lepas, paralel: 1 });
    g.muat(['a', 'b']);
    p.tunggu.get('a')!.selesai();
    await vi.advanceTimersByTimeAsync(0);
    g.tutup();
    expect(lepas).toHaveBeenCalledWith('blob:1');
    expect(g.url('a')).toBeNull();
    p.tunggu.get('b')!.selesai();
    await vi.advanceTimersByTimeAsync(0);
    expect(g.url('b')).toBeNull();
    expect(p.urutan).toEqual(['a', 'b']);
  });
});
