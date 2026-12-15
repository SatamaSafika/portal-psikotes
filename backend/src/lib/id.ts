import type { Request } from 'express';

/** Batas kolom INT di SQL Server. Nomor di atasnya pasti tidak ada, dan akan menjadi galat server bila diteruskan ke query. */
const ID_MAKS = 2_147_483_647;

/** Nomor baris dari teks: bilangan bulat positif yang muat di kolom INT. Null bila tidak sah. */
export function bacaId(teks: unknown): number | null {
  if (typeof teks !== 'string' || !/^[1-9]\d{0,9}$/.test(teks)) return null;
  const id = Number(teks);
  return id <= ID_MAKS ? id : null;
}

/** Nomor dari :id di alamat. Null bila tidak sah; pemanggil membalas 404. */
export function idDari(req: Request): number | null {
  return bacaId(req.params.id);
}
