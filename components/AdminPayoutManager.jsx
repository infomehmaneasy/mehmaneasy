"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Banknote, Check, CircleAlert, Clock3, Landmark, RefreshCw, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const inputClass =
  "mt-1.5 w-full rounded-xl border border-[#e8e7e1] bg-white px-3.5 py-3 text-sm text-[#29352f] outline-none transition placeholder:text-[#a0a8a2] focus:border-[#9faea4] focus:ring-2 focus:ring-[#e7eee9]";

function formatAmount(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

export default function AdminPayoutManager() {
  const { fetchWithAuth } = useAuth();
  const [data, setData] = useState({ accounts: [], bookings: [], payouts: [] });
  const [selectedBookingId, setSelectedBookingId] = useState("");
  const [amount, setAmount] = useState("");
  const [fundsReference, setFundsReference] = useState("");
  const [notes, setNotes] = useState("");
  const [confirmedFunds, setConfirmedFunds] = useState(false);
  const [reviewNotes, setReviewNotes] = useState({});
  const [transferReferences, setTransferReferences] = useState({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadPayouts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetchWithAuth("/api/admin/payouts");
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to load payout information.");
      setData({
        accounts: result.accounts || [],
        bookings: result.bookings || [],
        payouts: result.payouts || [],
      });
    } catch (loadError) {
      setError(loadError.message || "Unable to load payout information.");
    } finally {
      setLoading(false);
    }
  }, [fetchWithAuth]);

  useEffect(() => {
    loadPayouts();
  }, [loadPayouts]);

  const eligibleBookings = useMemo(
    () => data.bookings.filter((booking) => booking.hasVerifiedAccount && booking.availableAmount > 0),
    [data.bookings]
  );
  const selectedBooking = eligibleBookings.find((booking) => booking.id === selectedBookingId);
  const pendingPayouts = data.payouts.filter((payout) => payout.status === "pending");
  const paidPayouts = data.payouts.filter((payout) => payout.status === "paid");

  function selectBooking(value) {
    setSelectedBookingId(value);
    const booking = eligibleBookings.find((item) => item.id === value);
    setAmount(booking ? String(booking.availableAmount) : "");
  }

  async function createPayout(event) {
    event.preventDefault();
    if (!selectedBooking) return;
    setBusyId("create");
    setError("");
    setMessage("");
    try {
      const response = await fetchWithAuth("/api/admin/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: selectedBooking.id,
          hostId: selectedBooking.host_id,
          amount,
          fundsReference,
          notes,
          confirmFundsReceived: confirmedFunds,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to create payout record.");
      setSelectedBookingId("");
      setAmount("");
      setFundsReference("");
      setNotes("");
      setConfirmedFunds(false);
      setMessage("Payout record added to the manual transfer queue.");
      await loadPayouts();
    } catch (createError) {
      setError(createError.message || "Unable to create payout record.");
    } finally {
      setBusyId("");
    }
  }

  async function reviewAccount(account, reviewStatus) {
    const reviewNote = (reviewNotes[account.host_id] || "").trim();
    if (reviewStatus === "action_required" && reviewNote.length < 5) {
      setError("Add a short correction note before requesting an update.");
      return;
    }
    setBusyId(`review-${account.host_id}`);
    setError("");
    setMessage("");
    try {
      const response = await fetchWithAuth("/api/admin/payouts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review_account",
          hostId: account.host_id,
          reviewStatus,
          reviewNote,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update bank detail review.");
      setMessage(reviewStatus === "verified" ? "Bank details verified." : "Correction request saved.");
      await loadPayouts();
    } catch (reviewError) {
      setError(reviewError.message || "Unable to update bank detail review.");
    } finally {
      setBusyId("");
    }
  }

  async function markTransferred(payout) {
    const transferReference = (transferReferences[payout.id] || "").trim();
    if (transferReference.length < 4) {
      setError("Enter the bank transfer reference/UTR before marking a payout transferred.");
      return;
    }
    setBusyId(payout.id);
    setError("");
    setMessage("");
    try {
      const response = await fetchWithAuth("/api/admin/payouts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_paid", payoutId: payout.id, transferReference }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update payout status.");
      setMessage(result.notificationSent
        ? "Transfer reference saved; the host was notified by email."
        : "Transfer saved. The host dashboard shows this update, but email delivery could not be confirmed.");
      await loadPayouts();
    } catch (transferError) {
      setError(transferError.message || "Unable to update payout status.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="mt-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#88928b]">Finance operations</p>
          <h1 className="mt-1 font-sans text-2xl font-semibold text-[#29352f]">Host payouts</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#758078]">Review host bank details and keep a manual transfer record for completed stays.</p>
        </div>
        <button type="button" onClick={loadPayouts} disabled={loading} className="inline-flex items-center gap-2 rounded-full border border-[#e8e7e1] px-4 py-2.5 text-sm font-semibold text-[#34433b] hover:bg-[#f7f5f1] disabled:opacity-50">
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      <div className="flex gap-3 rounded-2xl border border-[#eee2c9] bg-[#fffaf0] p-4 text-sm leading-6 text-[#725c33]">
        <CircleAlert size={19} className="mt-0.5 shrink-0" />
        <p><strong>Manual tracking only.</strong> The website does not collect guest payments or send bank transfers. Create a payout only after you have independently confirmed the funds were received. Mark it transferred only after the external bank transfer is complete and you have its reference/UTR.</p>
      </div>

      {error && <p role="alert" className="rounded-xl bg-[#fff4f1] px-4 py-3 text-sm text-[#8d392c]">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-[#f1f7f2] px-4 py-3 text-sm text-[#355c43]">{message}</p>}

      {loading ? (
        <p className="rounded-2xl border border-[#e8e7e1] bg-white p-6 text-sm text-[#758078]">Loading host payout records…</p>
      ) : (
        <>
          <section className="rounded-2xl border border-[#e8e7e1] bg-white p-4 sm:p-6">
            <div className="flex items-center gap-2">
              <Landmark size={18} className="text-[#526058]" />
              <h2 className="font-sans text-lg font-semibold text-[#29352f]">Host bank accounts</h2>
              <span className="rounded-full bg-[#f7f5f1] px-2.5 py-1 text-xs font-semibold text-[#526058]">{data.accounts.length}</span>
            </div>
            {data.accounts.length ? (
              <div className="mt-4 grid gap-4 xl:grid-cols-2">
                {data.accounts.map((account) => (
                  <article key={account.host_id} className="rounded-2xl border border-[#eceae4] bg-[#fdfcfb] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-[#29352f]">{account.host?.name || "Host"}</h3>
                        <p className="mt-1 text-xs text-[#758078]">{account.host?.email || "No email on profile"}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        account.review_status === "verified"
                          ? "bg-[#eaf4ec] text-[#356044]"
                          : account.review_status === "action_required"
                            ? "bg-[#fff1ec] text-[#994636]"
                            : "bg-[#f3f0e9] text-[#716647]"
                      }`}>
                        {account.review_status === "verified" ? "Verified" : account.review_status === "action_required" ? "Update needed" : "Pending review"}
                      </span>
                    </div>
                    <dl className="mt-4 grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2">
                      <div><dt className="text-xs text-[#89928c]">Account holder</dt><dd className="mt-0.5 font-medium text-[#34433b]">{account.account_holder_name}</dd></div>
                      <div><dt className="text-xs text-[#89928c]">Bank</dt><dd className="mt-0.5 font-medium text-[#34433b]">{account.bank_name} · {account.account_type}</dd></div>
                      <div><dt className="text-xs text-[#89928c]">Account number</dt><dd className="mt-0.5 font-mono font-medium text-[#34433b]">{account.account_number}</dd></div>
                      <div><dt className="text-xs text-[#89928c]">IFSC</dt><dd className="mt-0.5 font-mono font-medium text-[#34433b]">{account.ifsc_code}</dd></div>
                      {account.upi_id && <div className="sm:col-span-2"><dt className="text-xs text-[#89928c]">UPI ID</dt><dd className="mt-0.5 font-medium text-[#34433b]">{account.upi_id}</dd></div>}
                    </dl>
                    {account.review_note && <p className="mt-3 rounded-xl bg-[#fff4f1] px-3 py-2 text-xs leading-5 text-[#8d392c]">Previous note: {account.review_note}</p>}
                    <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
                      <input
                        value={reviewNotes[account.host_id] ?? ""}
                        onChange={(event) => setReviewNotes((current) => ({ ...current, [account.host_id]: event.target.value }))}
                        maxLength={500}
                        placeholder="Reason if requesting a correction"
                        aria-label={`Review note for ${account.host?.name || "host"}`}
                        className="min-w-0 rounded-xl border border-[#e8e7e1] bg-white px-3 py-2.5 text-xs text-[#34433b] outline-none focus:border-[#9faea4]"
                      />
                      <button type="button" onClick={() => reviewAccount(account, "action_required")} disabled={busyId === `review-${account.host_id}`} className="rounded-full border border-[#e8e7e1] px-3 py-2 text-xs font-semibold text-[#75483d] hover:bg-[#fff4f1] disabled:opacity-50">Request update</button>
                      <button type="button" onClick={() => reviewAccount(account, "verified")} disabled={busyId === `review-${account.host_id}`} className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#293d34] px-3 py-2 text-xs font-semibold text-white hover:bg-[#20372f] disabled:opacity-50">
                        <ShieldCheck size={14} /> Verify
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-[#f7f5f1] p-4 text-sm text-[#758078]">No host bank details have been submitted.</p>
            )}
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.8fr)]">
            <form onSubmit={createPayout} className="rounded-2xl border border-[#e8e7e1] bg-white p-4 sm:p-6">
              <div className="flex items-center gap-2">
                <Banknote size={18} className="text-[#526058]" />
                <h2 className="font-sans text-lg font-semibold text-[#29352f]">Queue a manual payout</h2>
              </div>
              <p className="mt-1 text-xs leading-5 text-[#758078]">Only completed stays with verified bank details are available. Amounts already pending or transferred are reserved against the booking value.</p>
              <div className="mt-4 space-y-4">
                <label className="block text-xs font-semibold text-[#526058]">
                  Completed stay
                  <select required value={selectedBookingId} onChange={(event) => selectBooking(event.target.value)} className={inputClass}>
                    <option value="">Select a completed stay</option>
                    {eligibleBookings.map((booking) => (
                      <option key={booking.id} value={booking.id}>
                        {(booking.property?.title || "Stay")} · {(booking.host?.name || "Host")} · remaining {formatAmount(booking.availableAmount)}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedBooking && (
                  <div className="rounded-xl bg-[#f7f5f1] px-3.5 py-3 text-xs leading-5 text-[#526058]">
                    {selectedBooking.check_in} – {selectedBooking.check_out} · booking total {formatAmount(selectedBooking.subtotal)} · available {formatAmount(selectedBooking.availableAmount)}
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#526058]">
                    Payout amount (INR)
                    <input required type="number" min="0.01" step="0.01" max={selectedBooking?.availableAmount || undefined} value={amount} onChange={(event) => setAmount(event.target.value)} className={inputClass} placeholder="0.00" />
                  </label>
                  <label className="text-xs font-semibold text-[#526058]">
                    Reference for funds received
                    <input required minLength={4} maxLength={120} value={fundsReference} onChange={(event) => setFundsReference(event.target.value)} className={inputClass} placeholder="Verified collection reference" />
                  </label>
                </div>
                <label className="block text-xs font-semibold text-[#526058]">
                  Admin note <span className="font-normal text-[#8d9690]">(optional)</span>
                  <textarea maxLength={500} rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} className={inputClass} placeholder="Internal reconciliation note" />
                </label>
                <label className="flex items-start gap-2.5 text-xs leading-5 text-[#526058]">
                  <input type="checkbox" checked={confirmedFunds} onChange={(event) => setConfirmedFunds(event.target.checked)} className="mt-1 accent-[#293d34]" />
                  <span>I independently verified that funds for this stay have been received. I understand this only creates a tracking record and does not send money.</span>
                </label>
                <button type="submit" disabled={busyId === "create" || !selectedBooking || !confirmedFunds} className="inline-flex items-center gap-2 rounded-full bg-[#293d34] px-5 py-3 text-sm font-semibold text-white hover:bg-[#20372f] disabled:cursor-not-allowed disabled:opacity-50">
                  <Clock3 size={16} /> {busyId === "create" ? "Adding…" : "Add to transfer queue"}
                </button>
              </div>
            </form>

            <div className="rounded-2xl border border-[#e8e7e1] bg-white p-4 sm:p-6">
              <h2 className="font-sans text-lg font-semibold text-[#29352f]">Transfer queue</h2>
              <p className="mt-1 text-xs leading-5 text-[#758078]">After completing a bank transfer outside the website, save its reference to close the record.</p>
              {pendingPayouts.length ? (
                <ul className="mt-4 space-y-3">
                  {pendingPayouts.map((payout) => (
                    <li key={payout.id} className="rounded-xl border border-[#e8e7e1] bg-[#fdfcfb] p-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#29352f]">{formatAmount(payout.amount)} · {payout.host?.name || "Host"}</p>
                          <p className="mt-1 text-xs text-[#758078]">{payout.booking?.property?.title || "Completed stay"} · {formatDate(payout.created_at)}</p>
                          <p className="mt-1 text-[11px] text-[#89928c]">Funds ref: {payout.funds_reference}</p>
                        </div>
                        <span className="rounded-full bg-[#fff5e8] px-2.5 py-1 text-[11px] font-semibold text-[#8b6730]">Pending</span>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <input
                          value={transferReferences[payout.id] || ""}
                          onChange={(event) => setTransferReferences((current) => ({ ...current, [payout.id]: event.target.value }))}
                          maxLength={100}
                          placeholder="Bank transfer reference / UTR"
                          aria-label={`Transfer reference for ${payout.host?.name || "host"} payout`}
                          className="min-w-0 flex-1 rounded-xl border border-[#e8e7e1] bg-white px-3 py-2.5 text-xs text-[#34433b] outline-none focus:border-[#9faea4]"
                        />
                        <button type="button" onClick={() => markTransferred(payout)} disabled={busyId === payout.id} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#293d34] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#20372f] disabled:opacity-50">
                          <Check size={14} /> Mark transferred
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 rounded-xl bg-[#f7f5f1] p-4 text-sm text-[#758078]">No pending manual transfers.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-[#e8e7e1] bg-white p-4 sm:p-6">
            <h2 className="font-sans text-lg font-semibold text-[#29352f]">Transfer history <span className="ml-1 rounded-full bg-[#f7f5f1] px-2.5 py-1 text-xs text-[#526058]">{paidPayouts.length}</span></h2>
            {paidPayouts.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead><tr className="text-xs text-[#89928c]"><th className="pb-3 font-medium">Host / stay</th><th className="pb-3 font-medium">Amount</th><th className="pb-3 font-medium">Transfer ref</th><th className="pb-3 font-medium">Date</th></tr></thead>
                  <tbody>{paidPayouts.map((payout) => (
                    <tr key={payout.id} className="border-t border-[#eeeae3]">
                      <td className="py-3 pr-4"><span className="font-medium text-[#34433b]">{payout.host?.name || "Host"}</span><span className="block text-xs text-[#89928c]">{payout.booking?.property?.title || "Completed stay"}</span></td>
                      <td className="py-3 pr-4 font-medium text-[#34433b]">{formatAmount(payout.amount)}</td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#526058]">{payout.transfer_reference}</td>
                      <td className="py-3 text-xs text-[#758078]">{formatDate(payout.paid_at)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : (
              <p className="mt-4 rounded-xl bg-[#f7f5f1] p-4 text-sm text-[#758078]">No completed transfers recorded.</p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
