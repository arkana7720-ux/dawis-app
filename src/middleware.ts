import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseKey, supabaseUrl } from "@/lib/supabase";
import { ambilClaims, iatDiMasaDepan } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/register"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(supabaseUrl(), supabaseKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) {
          response.cookies.set(name, value, options);
        }
      },
    },
  });

  // Verifikasi JWT secara lokal memakai kunci publik proyek (JWKS di-cache),
  // jadi tidak perlu memanggil server Auth Supabase setiap request.
  let claims = await ambilClaims(supabase);

  // Token dengan `iat` di masa depan ditolak database ("JWT issued at
  // future"). Segarkan sesi supaya pengguna dapat token baru tanpa harus
  // logout manual. Kalau tetap gagal, bersihkan sesi lokal dan minta login.
  if (claims?.sub && iatDiMasaDepan(claims)) {
    try {
      await supabase.auth.refreshSession();
      claims = await ambilClaims(supabase);
    } catch {
      // ditangani di bawah
    }

    if (claims?.sub && iatDiMasaDepan(claims)) {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch {
        // abaikan
      }
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.includes(pathname);

  if (!claims?.sub && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }

  if (claims?.sub && isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
