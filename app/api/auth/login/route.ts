import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { isAdminEmail } from "@/lib/admin-emails";

// Server-side sign-in: works even if the browser's JavaScript doesn't run.
// The form posts here; we set the session cookies and redirect (303) to the right place.
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");

  const back = (code: string) => NextResponse.redirect(new URL(`/login?e=${code}`, req.url), 303);
  if (!email || !password) return back("missing");

  // Cookies written during sign-in are collected, then put on the final redirect
  const pending: { name: string; value: string; options: any }[] = [];
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (cookies) => cookies.forEach((c) => pending.push(c)),
      },
    }
  );

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) return back("invalid");

  // Where should this account go?
  let dest = "/";
  if (!isAdminEmail(data.user.email)) {
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
    const { data: agent } = await admin.from("sales_agents").select("id").eq("user_id", data.user.id).maybeSingle();
    if (agent) {
      dest = "/agent";
    } else {
      await supabase.auth.signOut();
      const res = back("not_allowed");
      pending.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      return res;
    }
  }

  const res = NextResponse.redirect(new URL(dest, req.url), 303);
  pending.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
  res.headers.set("Cache-Control", "no-store");
  return res;
}
