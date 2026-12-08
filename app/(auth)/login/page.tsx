"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase-browser";
import { ShieldCheck, Loader2 } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const e = params.get("e");
    if (e === "invalid") setError("Wrong email or password. Please try again.");
    if (e === "missing") setError("Please enter your email and password.");
    if (e === "not_allowed") setError("That account doesn't have access here. Use an admin or agent account.");
    if (e) window.history.replaceState(null, "", "/login");
    if (params.get("error") === "not_admin") {
      setError("That account doesn't have admin access. Sign in with an admin or agent account.");
      // Sign the old account out, then clean the address so it never signs anyone out again
      createSupabaseBrowser().auth.signOut().finally(() => {
        window.history.replaceState(null, "", "/login");
      });
    }
  }, []);

  // The form posts straight to the server (/api/auth/login), which signs in and redirects.
  // No client-side navigation, so it works on every phone browser.
  function handleSubmit() {
    setLoading(true);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 p-4">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center gap-3 mb-8">
          <div className="bg-purple-600 p-3 rounded-xl">
            <ShieldCheck className="w-7 h-7 text-white" />
          </div>
          <div>
            <div className="text-white font-bold text-xl">ELEVATE</div>
            <div className="text-purple-400 text-sm font-semibold tracking-wide">ADMIN DASHBOARD</div>
          </div>
        </div>

        <form method="POST" action="/api/auth/login" onSubmit={handleSubmit} className="bg-slate-800 rounded-2xl p-6 space-y-4 border border-slate-700">
          <h2 className="text-white font-semibold text-lg mb-2">Sign in</h2>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Email</label>
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-3 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="admin@example.com"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-400">Password</label>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full px-3 py-2.5 bg-slate-700 border border-slate-600 rounded-lg text-white text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-purple-500"
              placeholder="••••••••"
            />
          </div>

          {error && <p className="text-red-400 text-sm">{error}</p>}

          <button
            type="submit"
            className="w-full py-2.5 bg-purple-600 hover:bg-purple-700 text-white font-semibold rounded-lg text-sm transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
