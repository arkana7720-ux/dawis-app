import { NextResponse } from "next/server";
import { getDb } from "./db";
import { ambilClaims, iatDiMasaDepan } from "./session";

/** Ambil client database + user yang sedang login untuk Route Handler. */
export async function withDb() {
  const db = await getDb();
  // Verifikasi JWT dilakukan lokal (lihat lib/session.ts) agar tidak ada
  // perjalanan bolak-balik ke server Auth di setiap request.
  let claims = await ambilClaims(db);

  // Token bisa ditolak PostgREST kalau `iat`-nya di masa depan ("JWT issued
  // at future"), mis. karena jam perangkat saat login lebih maju. Segarkan
  // sesi sekali supaya dapat token baru dengan jam server yang benar.
  if (claims?.sub && iatDiMasaDepan(claims)) {
    try {
      await db.auth.refreshSession();
      claims = await ambilClaims(db);
    } catch {
      // biarkan; di bawah akan dianggap sesi tidak valid
    }
  }

  const id = typeof claims?.sub === "string" ? claims.sub : null;
  const perluLogin = !!(claims?.sub && iatDiMasaDepan(claims));
  return { db, user: id && !perluLogin ? { id } : null };
}

export function unauthorized() {
  return NextResponse.json(
    { error: "Sesi tidak ditemukan. Silakan login ulang.", code: "sesi" },
    { status: 401 }
  );
}

export function forbidden() {
  return NextResponse.json(
    { error: "Halaman ini hanya untuk pengelola akun." },
    { status: 403 }
  );
}

/** Error JWT dari PostgREST yang bisa dipulihkan dengan menyegarkan sesi. */
function isSesiBermasalah(message: string): boolean {
  return /jwt (issued at future|expired|malformed)|invalid jwt|pgrst30[0-9]/i.test(
    message
  );
}

export function fail(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  if (isSesiBermasalah(message)) {
    return NextResponse.json(
      {
        error: "Sesi perlu diperbarui. Halaman akan dimuat ulang otomatis.",
        code: "sesi",
      },
      { status: 401 }
    );
  }
  return NextResponse.json({ error: message }, { status: 500 });
}
