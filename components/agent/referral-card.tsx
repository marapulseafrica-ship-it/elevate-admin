"use client";

import { useState } from "react";
import { Copy, Check, Share2 } from "lucide-react";

export function ReferralCard({ code, name }: { code: string; name: string }) {
  const link = `https://elevate-crm-gamma.vercel.app/signup?ref=${code}`;
  const [copied, setCopied] = useState<string | null>(null);
  const msg = `Hi! I'm ${name} from ElevateAI. Sign up your restaurant here (first month free): ${link}`;

  function copy(text: string, what: string) {
    navigator.clipboard?.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(null), 2000); });
  }

  return (
    <div className="bg-gradient-to-br from-purple-600 to-indigo-600 text-white rounded-xl p-5 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wide text-purple-200 font-semibold">Your agent code</div>
          <div className="text-3xl font-bold font-mono tracking-wider">{code}</div>
        </div>
        <button onClick={() => copy(code, "code")} className="bg-white/15 hover:bg-white/25 rounded-lg px-3 py-2 text-xs font-semibold inline-flex items-center gap-1">
          {copied === "code" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied === "code" ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="text-sm text-purple-100">
        Restaurants must sign up with your link or code — that&apos;s how you get credit, your bonus and commission. No code, no credit.
      </p>
      <div className="flex flex-col sm:flex-row gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer"
          className="flex-1 bg-emerald-500 hover:bg-emerald-600 rounded-lg py-2.5 text-sm font-semibold text-center inline-flex items-center justify-center gap-1.5">
          <Share2 className="w-4 h-4" /> Send sign-up link on WhatsApp
        </a>
        <button onClick={() => copy(link, "link")} className="flex-1 bg-white/15 hover:bg-white/25 rounded-lg py-2.5 text-sm font-semibold">
          {copied === "link" ? "✓ Link copied" : "Copy sign-up link"}
        </button>
      </div>
    </div>
  );
}
