"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { X, Building2, UserPlus } from "lucide-react";
import { createInvoice } from "@/app/actions/invoices";
import { toast } from "sonner";

const PLANS = ["basic", "pro", "premium", "setup_fee"];
const PLAN_PRICES: Record<string, number> = { basic: 20, pro: 40, premium: 80, setup_fee: 50 };
// One-time WhatsApp + email setup: $25 Uganda, $50 Zambia
const setupFeeFor = (currency: string) => (currency === "UGX" ? 25 : 50);
const PLAN_LABELS: Record<string, string> = {
  starter: "Starter", basic: "Basic", pro: "Pro", premium: "Premium", setup_fee: "WhatsApp & email setup (one-time)",
};
const CURRENCIES = ["ZMW", "UGX"] as const;
const currencyForCountry = (c?: string | null) => ((c ?? "ZM").toUpperCase() === "UG" ? "UGX" : "ZMW");
const roundLocal = (n: number, cur: string) => (cur === "UGX" ? Math.ceil(n / 100) * 100 : Math.ceil(n));

type ClientMode = "existing" | "external";

export function GenerateModal({ restaurants }: { restaurants: { id: string; name: string; email: string; country?: string | null }[] }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientMode, setClientMode] = useState<ClientMode>("existing");
  const [form, setForm] = useState({
    restaurantId: "",
    clientName: "",
    clientEmail: "",
    plan: "basic",
    amount_usd: "20",
    amount_local: "",
    currency: "ZMW",
    notes: "",
    due_at: "",
  });
  const [rate, setRate] = useState<number | null>(null);
  const [localEdited, setLocalEdited] = useState(false);

  // Fetch today's live rate whenever the currency changes
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRate(null);
    fetch(`/api/fx?currency=${form.currency}`)
      .then((r) => r.json())
      .then((d) => { if (!cancelled && d?.rate) setRate(Number(d.rate)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [open, form.currency]);

  // Keep the local amount in step with USD × live rate (unless typed over by hand)
  useEffect(() => {
    if (rate == null || localEdited) return;
    const usd = parseFloat(form.amount_usd);
    setForm((f) => ({ ...f, amount_local: usd > 0 ? String(roundLocal(usd * rate, f.currency)) : "" }));
  }, [rate, form.amount_usd, form.currency, localEdited]);

  function handlePlanChange(plan: string) {
    setLocalEdited(false);
    setForm((f) => ({ ...f, plan, amount_usd: String(plan === "setup_fee" ? setupFeeFor(f.currency) : PLAN_PRICES[plan] ?? 20) }));
  }

  function handleModeChange(mode: ClientMode) {
    setClientMode(mode);
    setError(null);
    setForm((f) => ({ ...f, restaurantId: "", clientName: "", clientEmail: "" }));
  }

  function handleClose() {
    setOpen(false);
    setError(null);
    setClientMode("existing");
    setLocalEdited(false);
    setForm({ restaurantId: "", clientName: "", clientEmail: "", plan: "basic", amount_usd: "20", amount_local: "", currency: "ZMW", notes: "", due_at: "" });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (clientMode === "existing" && !form.restaurantId) {
      setError("Please select a restaurant.");
      return;
    }
    if (clientMode === "external" && !form.clientName.trim()) {
      setError("Please enter the client name.");
      return;
    }
    if (!form.amount_usd || Number(form.amount_usd) <= 0) {
      setError("Please enter a valid amount.");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      const invoiceNumber = await createInvoice({
        restaurantId: clientMode === "existing" ? form.restaurantId : undefined,
        clientName: clientMode === "external" ? form.clientName.trim() : undefined,
        clientEmail: clientMode === "external" ? form.clientEmail.trim() : undefined,
        plan: form.plan,
        amount_usd: parseFloat(form.amount_usd),
        amount_local: form.amount_local ? parseFloat(form.amount_local) : undefined,
        currency: form.currency,
        exchange_rate: rate ?? undefined,
        notes: form.notes || undefined,
        due_at: form.due_at || undefined,
      });
      toast.success(`Invoice ${invoiceNumber} created`);
      handleClose();
      window.location.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate invoice.");
      setSaving(false);
    }
  }

  if (!open) {
    return <Button onClick={() => setOpen(true)} size="sm">+ Generate Invoice</Button>;
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h3 className="font-semibold text-slate-800">Generate Invoice</h3>
          <button onClick={handleClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">

          {/* Client type toggle */}
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-2">Bill to</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleModeChange("existing")}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-sm font-medium transition-colors ${
                  clientMode === "existing"
                    ? "bg-purple-50 border-purple-400 text-purple-700"
                    : "border-slate-200 text-slate-500 hover:border-slate-300"
                }`}
              >
                <Building2 className="w-4 h-4" />
                Existing restaurant
              </button>
              <button
                type="button"
                onClick={() => handleModeChange("external")}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-sm font-medium transition-colors ${
                  clientMode === "external"
                    ? "bg-purple-50 border-purple-400 text-purple-700"
                    : "border-slate-200 text-slate-500 hover:border-slate-300"
                }`}
              >
                <UserPlus className="w-4 h-4" />
                External client
              </button>
            </div>
          </div>

          {/* Existing restaurant selector */}
          {clientMode === "existing" && (
            <div>
              <label className="text-xs font-medium text-slate-500 block mb-1">Restaurant *</label>
              <select
                value={form.restaurantId}
                onChange={(e) => {
                  const r = restaurants.find((x) => x.id === e.target.value);
                  setLocalEdited(false);
                  setForm((f) => {
                    const currency = currencyForCountry(r?.country);
                    return { ...f, restaurantId: e.target.value, currency, amount_usd: f.plan === "setup_fee" ? String(setupFeeFor(currency)) : f.amount_usd };
                  });
                }}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-400"
              >
                <option value="">Select restaurant…</option>
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>{r.name} ({r.email})</option>
                ))}
              </select>
            </div>
          )}

          {/* External client fields */}
          {clientMode === "external" && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-500 block mb-1">Client / Business name *</label>
                <input
                  type="text"
                  value={form.clientName}
                  onChange={(e) => setForm((f) => ({ ...f, clientName: e.target.value }))}
                  placeholder="e.g. Lusaka Grill House"
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-500 block mb-1">Email (optional)</label>
                <input
                  type="email"
                  value={form.clientEmail}
                  onChange={(e) => setForm((f) => ({ ...f, clientEmail: e.target.value }))}
                  placeholder="client@example.com"
                  className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
                />
              </div>
            </div>
          )}

          {/* Plan + Due date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500 block mb-1">Plan</label>
              <select
                value={form.plan}
                onChange={(e) => handlePlanChange(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-400"
              >
                {PLANS.map((p) => (
                  <option key={p} value={p}>{PLAN_LABELS[p] ?? p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 block mb-1">Due date</label>
              <input
                type="date"
                value={form.due_at}
                onChange={(e) => setForm((f) => ({ ...f, due_at: e.target.value }))}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
            </div>
          </div>

          {/* Amounts */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-500 block mb-1">Amount (USD) *</label>
              <input
                type="number" step="0.01" min="0.01" required
                value={form.amount_usd}
                onChange={(e) => setForm((f) => ({ ...f, amount_usd: e.target.value }))}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-500 block mb-1 flex items-center gap-1">
                Amount (
                <select
                  value={form.currency}
                  onChange={(e) => { setLocalEdited(false); setForm((f) => ({ ...f, currency: e.target.value })); }}
                  className="bg-transparent font-semibold text-slate-700 focus:outline-none"
                >
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                )
              </label>
              <input
                type="number" step="1" min="0"
                value={form.amount_local}
                placeholder={rate == null ? "Loading rate…" : ""}
                onChange={(e) => { setLocalEdited(true); setForm((f) => ({ ...f, amount_local: e.target.value })); }}
                className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400"
              />
            </div>
          </div>
          <p className="text-xs text-slate-400 -mt-2">
            {rate != null
              ? `Today's rate: 1 USD = ${form.currency} ${rate.toLocaleString("en-US", { maximumFractionDigits: form.currency === "UGX" ? 0 : 2 })}`
              : "Fetching today's exchange rate…"}
          </p>

          {/* Notes */}
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Notes (optional)</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="e.g. April subscription"
              className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-400 resize-none"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
          )}

          <div className="flex gap-2 justify-end pt-1">
            <Button type="button" variant="outline" size="sm" onClick={handleClose}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>Generate</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
