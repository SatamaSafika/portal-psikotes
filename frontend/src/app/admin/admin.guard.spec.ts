// Guard dashboard HC (B-15): bedakan "belum login" dari gangguan server (pelajaran kritik pak Kundang).
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter, type ActivatedRouteSnapshot, type RouterStateSnapshot } from '@angular/router';
import { adminGuard } from './admin.guard';

describe('adminGuard (B-15)', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function jalankan(balas: (r: ReturnType<HttpTestingController['expectOne']>) => void, url = '/admin/hasil'): Promise<unknown> {
    const hasil = TestBed.runInInjectionContext(() =>
      adminGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot),
    ) as Promise<unknown>;
    balas(await vi.waitFor(() => http.expectOne('/api/admin/saya')));
    return hasil;
  }

  const alamat = (hasil: unknown): string => TestBed.inject(Router).serializeUrl(hasil as UrlTree);

  it('sudah login: lolos', async () => {
    expect(await jalankan((r) => r.flush({ username: 'admin.uji' }))).toBe(true);
  });

  it('401 dan 403: ke halaman Masuk', async () => {
    expect(alamat(await jalankan((r) => r.flush({}, { status: 401, statusText: 'Unauthorized' })))).toBe('/admin/masuk');
    expect(alamat(await jalankan((r) => r.flush({}, { status: 403, statusText: 'Forbidden' })))).toBe('/admin/masuk');
  });

  it('server gangguan, terlalu banyak permintaan, koneksi putus: halaman gangguan, bukan Masuk', async () => {
    expect(alamat(await jalankan((r) => r.flush({}, { status: 503, statusText: 'Service Unavailable' }))))
      .toBe('/gangguan?kembali=%2Fadmin%2Fhasil&status=503');
    expect(alamat(await jalankan((r) => r.flush({}, { status: 429, statusText: 'Too Many Requests' }), '/admin')))
      .toBe('/gangguan?kembali=%2Fadmin&status=429');
    expect(alamat(await jalankan((r) => r.error(new ProgressEvent('error')), '/admin/token?x=1')))
      .toBe('/gangguan?kembali=%2Fadmin%2Ftoken&status=0');
  });
});
