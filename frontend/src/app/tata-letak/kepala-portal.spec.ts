import { TestBed } from '@angular/core/testing';
import { KepalaPortal } from './kepala-portal';

/** Stepper peserta prototipe v54 (B-19b F-4): langkah lewat bercentang, langkah aktif aria-current, label "n dari 6". */
describe('KepalaPortal: stepper', () => {
  function buka(langkah: number | null, keterangan: string | null = null): HTMLElement {
    const fixture = TestBed.createComponent(KepalaPortal);
    fixture.componentRef.setInput('langkah', langkah);
    fixture.componentRef.setInput('keterangan', keterangan);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const teks = (el: Element | null | undefined): string => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  it('langkah 3: dua langkah lewat bercentang, langkah 3 aktif, sisanya bernomor', () => {
    const akar = buka(3);
    const ol = akar.querySelector('ol.stepper');
    expect(ol?.getAttribute('aria-label')).toBe('Tahapan tes, langkah 3 dari 6');
    const li = [...akar.querySelectorAll('ol.stepper li')];
    expect(li.length).toBe(6);
    expect(li.map((l) => teks(l.querySelector('.titik')))).toEqual(['✓', '✓', '3', '4', '5', '6']);
    expect(li.map((l) => l.className.trim())).toEqual(['selesai', 'selesai', 'aktif', '', '', '']);
    expect(li.map((l) => l.getAttribute('aria-current'))).toEqual([null, null, 'step', null, null, null]);
    // Bulatan disembunyikan dari pembaca layar; langkah lewat diberi "(selesai)" yang hanya untuk pembaca layar.
    expect(li[0].querySelector('.titik')?.getAttribute('aria-hidden')).toBe('true');
    expect(teks(li[0].querySelector('.label'))).toBe('Pilih tes (selesai)');
    expect(teks(li[0].querySelector('.sr-only'))).toBe('(selesai)');
    expect(li[2].querySelector('.sr-only')).toBeNull();
  });

  it('langkah 1 (Pilih tes) dan 6 (Selesai): tanpa langkah lewat / semua lewat', () => {
    expect([...buka(1).querySelectorAll('li.selesai')].length).toBe(0);
    const akhir = buka(6);
    expect([...akhir.querySelectorAll('li.selesai')].length).toBe(5);
    expect(teks(akhir.querySelector('li.aktif .label'))).toBe('Selesai');
  });

  it('tanpa langkah: tidak ada stepper; keterangan tampil bila diisi', () => {
    expect(buka(null).querySelector('ol')).toBeNull();
    const akar = buka(null, 'Tes 2 · Sisa waktu 05:00');
    expect(akar.querySelector('ol')).toBeNull();
    expect(teks(akar.querySelector('.kepala-isi .teks-redup'))).toBe('Tes 2 · Sisa waktu 05:00');
  });
});
