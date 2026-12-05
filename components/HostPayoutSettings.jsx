"use client";

import { useCallback, useEffect, useState } from "react";
import { Banknote, CircleAlert, CircleCheck, Clock3, Landmark, Save } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const EMPTY_FORM = {
  accountHolderName: "",
  bankName: "",
  accountNumber: "",
  accountNumberConfirmation: "",
  ifscCode: "",
  accountType: "savings",
  upiId: "",
};

const inputClass =
  "mt-1.5 w-full rounded-xl border border-[#e8e7e1] bg-white px-3.5 py-3 text-sm text-[#29352f] outline-none transition placeholder:text-[#a0a8a2] focus:border-[#9faea4] focus:ring-2 focus:ring-[#e7eee9]";

function formatAmount(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function statusLabel(status) {
  if (status === "verified") return "Bank details verified";
  if (status === "action_required") return "Update needed";
  return "Under review";
}

export default function HostPayoutSettings() {
  const { fetchWithAuth } = useAuth();
  const [account, setAccount] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadPayoutDetails = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchWithAuth("/api/host/payout-account");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load payout details.");
      setAccount(data.account || null);
      setPayouts(data.payouts || []);
      if (data.account) {
        setForm((current) => ({
          ...current,
          accountHolderName: data.account.accountHolderName || "",
          bankName: data.account.bankName || "",
          ifscCode: data.account.ifscCode || "",
          accountType: data.account.accountType || "savings",
          upiId: data.account.upiId || "",
        }));
      }
    } catch (loadError) {
      setError(loadError.message || "Unable to load payout details.");
    } finally {
      setLoading(false);
    }
  }, [fetchWithAuth]);

  useEffect(() => {
    loadPayoutDetails();
  }, [loadPayoutDetails]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveAccount(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetchWithAuth("/api/host/payout-account", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save payout details.");
      setAccount(data.account);
      setForm((current) => ({ ...current, accountNumber: "", accountNumberConfirmation: "" }));
      setMessage("Bank details saved and sent for admin verification.");
      await loadPayoutDetails();
    } catch (saveError) {
      setError(saveError.message || "Unable to save payout details.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#f7f5f1] text-[#526058]">
          <Banknote size={19} />
        </span>
        <div>
          <h2 className="font-sans text-lg font-semibold text-[#29352f]">Payouts</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#758078]">
            Add the bank account where verified host payouts should be sent. Only you and authorized admins can access these details.
          </p>
        </div>
      </div>

      <div className="mt-4 flex gap-3 rounded-xl border border-[#eee2c9] bg-[#fffaf0] px-4 py-3 text-sm leading-6 text-[#725c33]">
        <CircleAlert size={18} className="mt-0.5 shrink-0" />
        <p>Payment collection and bank transfers are not automated yet. This page stores your payout details and displays transfer records after an admin verifies funds and completes an external bank transfer.</p>
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff4f1] px-4 py-3 text-sm text-[#8d392c]">{error}</p>}
      {message && <p role="status" className="mt-4 rounded-xl bg-[#f1f7f2] px-4 py-3 text-sm text-[#355c43]">{message}</p>}

      {loading ? (
        <p className="mt-5 text-sm text-[#758078]">Loading payout details…</p>
      ) : (
        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
          <form onSubmit={saveAccount} className="rounded-2xl border border-[#e8e7e1] bg-white p-4 sm:p-5">
            {account && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f7f5f1] px-3.5 py-3">
                <div className="flex items-center gap-2 text-sm font-medium text-[#34433b]">
                  <Landmark size={16} />
                  {account.bankName} · {account.accountNumberMasked}
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  account.reviewStatus === "verified"
                    ? "bg-[#eaf4ec] text-[#356044]"
                    : account.reviewStatus === "action_required"
                      ? "bg-[#fff1ec] text-[#994636]"
                      : "bg-[#f3f0e9] text-[#716647]"
                }`}>
                  {statusLabel(account.reviewStatus)}
                </span>
              </div>
            )}
            {account?.reviewNote && (
              <p className="mb-4 rounded-xl bg-[#fff4f1] px-3.5 py-3 text-sm leading-5 text-[#8d392c]">
                Admin note: {account.reviewNote}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#526058]">
                Account holder name
                <input required maxLength={120} autoComplete="name" value={form.accountHolderName} onChange={(event) => update("accountHolderName", event.target.value)} className={inputClass} />
              </label>
              <label className="text-xs font-semibold text-[#526058]">
                Bank name
                <input required maxLength={120} autoComplete="organization" value={form.bankName} onChange={(event) => update("bankName", event.target.value)} className={inputClass} />
              </label>
              <label className="text-xs font-semibold text-[#526058]">
                Account number
                <input required minLength={9} maxLength={18} inputMode="numeric" autoComplete="off" value={form.accountNumber} onChange={(event) => update("accountNumber", event.target.value)} className={inputClass} placeholder={account ? "Re-enter to update account" : "9–18 digits"} />
              </label>
              <label className="text-xs font-semibold text-[#526058]">
                Confirm account number
                <input required minLength={9} maxLength={18} inputMode="numeric" autoComplete="off" value={form.accountNumberConfirmation} onChange={(event) => update("accountNumberConfirmation", event.target.value)} className={inputClass} placeholder="Enter it again" />
              </label>
              <label className="text-xs font-semibold text-[#526058]">
                IFSC code
                <input required minLength={11} maxLength={11} autoCapitalize="characters" autoComplete="off" value={form.ifscCode} onChange={(event) => update("ifscCode", event.target.value.toUpperCase())} className={inputClass} placeholder="e.g. HDFC0001234" />
              </label>
              <label className="text-xs font-semibold text-[#526058]">
                Account type
                <select value={form.accountType} onChange={(event) => update("accountType", event.target.value)} className={inputClass}>
                  <option value="savings">Savings</option>
                  <option value="current">Current</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[#526058] sm:col-span-2">
                UPI ID <span className="font-normal text-[#8d9690]">(optional)</span>
                <input maxLength={120} autoComplete="off" value={form.upiId} onChange={(event) => update("upiId", event.target.value)} className={inputClass} placeholder="name@bank" />
              </label>
            </div>
            <button type="submit" disabled={saving} className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#293d34] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#20372f] disabled:cursor-not-allowed disabled:opacity-60">
              <Save size={16} />
              {saving ? "Saving…" : account ? "Update bank details" : "Save bank details"}
            </button>
          </form>

          <aside className="rounded-2xl border border-[#e8e7e1] bg-[#fcfbf9] p-4 sm:p-5">
            <h3 className="font-sans text-base font-semibold text-[#29352f]">Payout activity</h3>
            <p className="mt-1 text-xs leading-5 text-[#758078]">You’ll see a record here after an admin schedules or completes a manual transfer.</p>
            {payouts.length ? (
              <ul className="mt-4 space-y-3">
                {payouts.map((payout) => (
                  <li key={payout.id} className="rounded-xl border border-[#e8e7e1] bg-white p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <strong className="text-sm text-[#29352f]">{formatAmount(payout.amount)}</strong>
                      <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        payout.status === "paid" ? "bg-[#eaf4ec] text-[#356044]" : "bg-[#fff5e8] text-[#8b6730]"
                      }`}>
                        {payout.status === "paid" ? "Transferred" : "Pending transfer"}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[#758078]">
                      {new Date(payout.created_at).toLocaleDateString("en-IN")}
                      {payout.transfer_reference ? ` · Ref ${payout.transfer_reference}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-4 rounded-xl bg-white px-4 py-5 text-center">
                {account?.reviewStatus === "verified" ? (
                  <CircleCheck size={19} className="mx-auto text-[#597763]" />
                ) : (
                  <Clock3 size={19} className="mx-auto text-[#8b8064]" />
                )}
                <p className="mt-2 text-sm font-medium text-[#526058]">No payout records yet</p>
                <p className="mt-1 text-xs leading-5 text-[#89928c]">Your account must be verified before an admin can record a payout.</p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
