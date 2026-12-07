/**
 * Satu-satunya pemetaan navigasi layar awal: huruf awal level (B-04, permintaan pemilik proyek 4 Desember 2026).
 * Senior Manager memakai N karena S sudah dipakai Supervisor. Hanya navigasi, bukan pembatas akses; level yang
 * belum aktif menampilkan "Belum tersedia" di landing-nya.
 */
const TUJUAN: Readonly<Record<string, string>> = {
  o: '/operator',
  f: '/foreman',
  s: '/supervisor',
  k: '/koordinator',
  m: '/manager',
  n: '/senior-manager',
};

function sedangMengisi(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
    target.isContentEditable ||
    target.closest('[contenteditable]:not([contenteditable="false"])') !== null
  );
}

/** Route tujuan, atau null bila penekanan tombol harus diabaikan. */
export function tujuanPintasan(e: KeyboardEvent): string | null {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || sedangMengisi(e.target)) return null;
  // e.key bisa kosong pada event buatan peramban (mis. isi otomatis).
  const tombol = (e.key ?? '').toLowerCase();
  return Object.hasOwn(TUJUAN, tombol) ? TUJUAN[tombol] : null;
}
