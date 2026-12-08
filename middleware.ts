import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAdminEmail } from "@/lib/admin-emails";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/login") || pathname === "/api/auth/login" || pathname.startsWith("/_next") || pathname === "/favicon.ico" || pathname === "/agent-signup") {
    return NextResponse.next();
  }

  const res = NextResponse.next();
  const isApi = pathname.startsWith("/api/");

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (cookies) => cookies.forEach(({ name, value, options }) => res.cookies.set(name, value, options)),
      },
    }
  );

  // getUser() verifies the session with Supabase (getSession() only reads the cookie)
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    if (isApi) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", req.url));
  }

  // Sales agent portal: any signed-in user; the agent layout checks they are an active agent.
  if (pathname === "/agent" || pathname.startsWith("/agent/")) return res;

  // Everything else (admin pages, server actions and every /api route) is admins only.
  if (!isAdminEmail(user.email)) {
    if (isApi) return NextResponse.json({ error: "Admins only" }, { status: 403 });
    return NextResponse.redirect(new URL("/agent", req.url));
  }

  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
