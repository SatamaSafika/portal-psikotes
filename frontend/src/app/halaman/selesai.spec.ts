import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Selesai } from './selesai';

/** Halaman Selesai: lencana centang hanya untuk tes yang benar-benar selesai; dihentikan / ditutup memakai lencana jeda. */
describe('halaman Selesai: lencana', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  function buka(alasan?: string): HTMLElement {
    const fixture = TestBed.createComponent(Selesai);
    if (alasan) fixture.componentRef.setInput('alasan', alasan);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Warna isi lingkaran lencana (lingkaran r=32). */
  const warnaLencana = (akar: HTMLElement): string | null =>
    akar.querySelector('app-ilustrasi circle[r="32"]')?.getAttribute('fill') ?? null;

  it('tes selesai biasa dan waktu habis: lencana centang hijau', () => {
    expect(warnaLencana(buka())).toBe('#3E8A63');
    expect(warnaLencana(buka('waktu'))).toBe('#3E8A63');
  });

  it('tes dihentikan: lencana jeda oranye, bukan centang', () => {
    const akar = buka('dihentikan');
    expect(akar.querySelector('h1')?.textContent).toContain('Tes dihentikan');
    expect(warnaLencana(akar)).toBe('#CB6015');
    expect(akar.querySelectorAll('app-ilustrasi path').length).toBe(0);
  });

  it('tes ditutup: lencana jeda oranye', () => {
    const akar = buka('ditutup');
    expect(akar.querySelector('h1')?.textContent).toContain('Tes ditutup');
    expect(warnaLencana(akar)).toBe('#CB6015');
  });
});
