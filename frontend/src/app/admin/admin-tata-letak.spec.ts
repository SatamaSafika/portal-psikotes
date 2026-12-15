import { HttpErrorResponse } from '@angular/common/http';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ApiAdmin } from './admin-api.service';
import { AdminSesi } from './admin-sesi.service';
import { AdminTataLetak, inisialAdmin } from './admin-tata-letak';

@Component({ template: '' })
class Kosong {}

describe('inisialAdmin', () => {
  it('huruf pertama tiap bagian, maksimal dua, huruf besar; kosong jadi HC', () => {
    expect(inisialAdmin('admin.uji')).toBe('AU');
    expect(inisialAdmin('admin.v2')).toBe('AV');
    expect(inisialAdmin('rina_wulan-dari')).toBe('RW');
    expect(inisialAdmin('hc')).toBe('H');
    expect(inisialAdmin('  ')).toBe('HC');
    expect(inisialAdmin(null)).toBe('HC');
  });
});

/** Bar HC prototipe v54 (B-19b H-1): satu bar, menu pil dengan aria-current, avatar inisial, Keluar tetap ada. */
describe('AdminTataLetak: bar HC', () => {
  let keluar: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    keluar = vi.fn(async () => undefined);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'admin/masuk', component: Kosong },
          {
            path: 'admin',
            component: AdminTataLetak,
            children: [
              { path: '', component: Kosong },
              { path: 'token', component: Kosong },
              { path: 'hasil', component: Kosong },
            ],
          },
        ]),
        { provide: ApiAdmin, useValue: { keluar } },
      ],
    });
  });

  const teks = (el: Element | null | undefined): string => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

  async function buka(url: string, username: string | null): Promise<{ akar: HTMLElement; harness: RouterTestingHarness }> {
    TestBed.inject(AdminSesi).username.set(username);
    const harness = await RouterTestingHarness.create(url);
    harness.detectChanges();
    return { akar: harness.routeNativeElement!.ownerDocument.querySelector('app-admin-tata-letak') as HTMLElement, harness };
  }

  it('menu aktif memakai kelas aktif dan aria-current="page"; Overview tidak ikut aktif di subrute', async () => {
    const { akar } = await buka('/admin/hasil', 'admin.uji');
    const menu = [...akar.querySelectorAll('nav.menu-hc a')];
    expect(akar.querySelector('nav.menu-hc')?.getAttribute('aria-label')).toBe('Menu dashboard');
    expect(menu.map(teks)).toEqual(['Overview', 'Token dan jadwal', 'Hasil dan laporan']);
    expect(menu.map((a) => a.getAttribute('aria-current'))).toEqual([null, null, 'page']);
    expect(menu.map((a) => a.classList.contains('aktif'))).toEqual([false, false, true]);
  });

  it('bar berisi tanda produk putih, lencana HC, avatar inisial, username, dan Keluar; tanpa nama perusahaan', async () => {
    const { akar } = await buka('/admin', 'admin.uji');
    const bar = akar.querySelector('header.bar-hc');
    expect(teks(bar?.querySelector('.merek-hc'))).toMatch(/^Portal Psikotes\s*HC$/);
    expect(teks(bar?.querySelector('.merek-hc small'))).toBe('HC');
    expect(bar?.querySelector('.merek-hc app-tanda-produk rect')?.getAttribute('fill')).toBe('#FFFFFF');
    expect(teks(bar?.querySelector('.avatar-admin'))).toBe('AU');
    expect(bar?.querySelector('.avatar-admin')?.getAttribute('aria-hidden')).toBe('true');
    expect(teks(bar?.querySelector('.nama-admin'))).toBe('admin.uji');
    expect(bar?.querySelector('.tombol-keluar')?.getAttribute('aria-label')).toBe('Keluar (admin.uji)');
    expect(teks(bar)).not.toMatch(/bakrie/i);
  });

  it('username kosong: avatar HC dan nama cadangan "Admin HC"', async () => {
    const { akar } = await buka('/admin', null);
    expect(teks(akar.querySelector('.avatar-admin'))).toBe('HC');
    expect(teks(akar.querySelector('.nama-admin'))).toBe('Admin HC');
  });

  it('Keluar: API keluar dipanggil, sesi dibersihkan, kembali ke halaman masuk', async () => {
    const { akar, harness } = await buka('/admin/token', 'admin.uji');
    (akar.querySelector('.tombol-keluar') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    expect(keluar).toHaveBeenCalledTimes(1);
    expect(TestBed.inject(AdminSesi).username()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/admin/masuk');
  });

  it('Keluar gagal: tetap di dashboard dengan pemberitahuan, lalu berhasil saat dicoba lagi', async () => {
    const { akar, harness } = await buka('/admin/token', 'admin.uji');
    const tombol = akar.querySelector('.tombol-keluar') as HTMLButtonElement;
    keluar.mockRejectedValueOnce(new HttpErrorResponse({ status: 0 }));
    tombol.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(teks(akar.querySelector('[role="alert"]'))).toContain('Anda belum keluar, sesi masih aktif');
    expect(TestBed.inject(AdminSesi).username()).toBe('admin.uji');
    expect(TestBed.inject(Router).url).toBe('/admin/token');
    expect(tombol.disabled).toBe(false);
    tombol.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/admin/masuk');
  });

  it('Keluar saat sesi server sudah berakhir (401): langsung ke halaman masuk', async () => {
    const { akar, harness } = await buka('/admin/token', 'admin.uji');
    keluar.mockRejectedValueOnce(new HttpErrorResponse({ status: 401 }));
    (akar.querySelector('.tombol-keluar') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(AdminSesi).username()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/admin/masuk');
  });
});
