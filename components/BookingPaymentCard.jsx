"use client";

import { useState } from "react";
import { CheckCircle2, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const UPI_ID = "pathakmadhav2803@oksbi";
const PAYMENT_LABELS = {
  awaiting_payment: "Deposit due",
  submitted: "Awaiting admin verification",
  verified: "Deposit verified",
  action_required: "Payment report needs attention",
  refund_pending: "Refund in progress",
  refunded: "Refund recorded",
};

function money(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getUpiUrl(booking, paymentApp = "upi://pay") {
  const parameters = new URLSearchParams({
    pa: UPI_ID,
    pn: "Mehmaan Easy",
    am: Number(booking.online_intended || 0).toFixed(2),
    cu: "INR",
    tn: `Booking ${booking.id.slice(0, 8)}`,
    tr: booking.id,
  });
  return `${paymentApp}?${parameters.toString()}`;
}

const PAYMENT_APPS = [
  { label: "Google Pay", scheme: "tez://upi/pay" },
  { label: "PhonePe", scheme: "phonepe://pay" },
  { label: "Paytm", scheme: "paytmmp://pay" },
  { label: "Other UPI app", scheme: "upi://pay" },
];

export default function BookingPaymentCard({ booking, onUpdated }) {
  const { fetchWithAuth } = useAuth();
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [notificationWarning, setNotificationWarning] = useState("");

  const status = booking.payment_status || "awaiting_payment";
  const canSubmit = ["awaiting_payment", "action_required"].includes(status) &&
    booking.status === "requested";

  async function copyUpiId() {
    setCopied(false);
    setError("");
    try {
      await navigator.clipboard.writeText(UPI_ID);
      setCopied(true);
    } catch (copyError) {
      console.error("Could not copy the admin UPI ID:", copyError);
      setError("Copy is unavailable in this browser. You can select the UPI ID and copy it manually.");
    }
  }

  async function submitPaymentReport(event) {
    event.preventDefault();
    setError("");
    const transactionReference = reference.trim();
    if (transactionReference.length < 4 || transactionReference.length > 120 || /[\r\n]/.test(transactionReference)) {
      setError("Enter the UPI transaction ID or UTR from your payment app.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetchWithAuth("/api/bookings/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          amount: Number(booking.online_intended),
          transactionReference,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit the payment report.");
      setNotificationWarning(data.notificationSent === true
        ? ""
        : "Your report was saved, but admin email delivery could not be confirmed. It remains visible in the admin dashboard.");
      onUpdated?.({
        ...booking,
        ...data.booking,
        paymentSubmission: data.submission || null,
      });
    } catch (submitError) {
      setError(submitError.message || "Unable to submit the payment report.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      id="booking-payment-options"
      className="mt-4 rounded-2xl border border-[#d9e3dc] bg-[#f7faf7] p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#376247]">
          {status === "verified" || status === "refunded"
            ? <CheckCircle2 size={19} />
            : <ShieldCheck size={19} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#65716a]">
            Manual UPI transfer · {PAYMENT_LABELS[status] || status}
          </p>
          <h4 className="mt-1 text-lg font-semibold text-[#29352f]">
            {status === "verified"
              ? "Your deposit is verified"
              : status === "submitted"
                ? "Your payment report is under review"
                : status === "action_required"
                  ? "Please review your payment details"
                  : status === "refund_pending"
                    ? "The admin is processing your refund"
                    : status === "refunded"
                      ? "Your refund has been recorded"
                      : `Deposit due now: ${money(booking.online_intended)}`}
          </h4>
        </div>
      </div>

      {canSubmit ? (
        <>
          <p className="mt-3 text-sm leading-6 text-[#526058]">
            Pay the 70% deposit directly to the admin. This is a manual UPI transfer, not a payment gateway; the admin checks the receiving account before marking it verified.
          </p>
          <div className="mt-4 rounded-xl border border-[#e1e6e1] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758078]">Amount to pay</p>
                <p className="mt-1 text-2xl font-semibold text-[#20372f]">{money(booking.online_intended)}</p>
              </div>
            </div>
            <div className="mt-4 border-t border-[#eeeeea] pt-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758078]">
                    Choose a payment app
                  </p>
                  <p className="mt-1 text-xs text-[#526058]">Pay the deposit using any UPI app</p>
                </div>
                <span className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#e8e7e1] bg-white p-1">
                  <img src="/upi%20logo.webp" alt="UPI" className="h-full w-full object-contain" />
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PAYMENT_APPS.map(({ label, scheme }) => (
                  <a
                    key={label}
                    href={getUpiUrl(booking, scheme)}
                    aria-label={`Open ${label}`}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#20372f] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#2d4a40]"
                  >
                    {label} <ExternalLink size={12} />
                  </a>
                ))}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#eeeeea] pt-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#758078]">Pay to admin UPI ID</p>
                <p className="mt-1 break-all text-sm font-semibold text-[#29352f]">{UPI_ID}</p>
              </div>
              <button
                type="button"
                onClick={copyUpiId}
                className="inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] px-3 py-2 text-xs font-semibold text-[#34433b]"
              >
                <Copy size={14} /> {copied ? "Copied" : "Copy UPI ID"}
              </button>
            </div>
            <p className="mt-3 text-xs leading-5 text-[#758078]">
              Choose an app installed on your phone. If it does not open, use another option or copy the UPI ID. Confirm the amount is exactly {money(booking.online_intended)} before paying. This is a manual transfer, not a payment gateway.
            </p>
          </div>

          {status === "action_required" && booking.paymentSubmission?.admin_note && (
            <p className="mt-3 rounded-xl border border-[#eadbb8] bg-[#fff9eb] p-3 text-sm leading-5 text-[#785c20]">
              <strong>Admin note:</strong> {booking.paymentSubmission.admin_note}
            </p>
          )}

          <form onSubmit={submitPaymentReport} className="mt-4">
            <label className="block text-xs font-semibold text-[#526058]">
              UPI transaction ID / UTR
              <input
                type="text"
                required
                minLength={4}
                maxLength={120}
                value={reference}
                onChange={(event) => setReference(event.target.value)}
                autoComplete="off"
                placeholder="Enter the reference shown by your UPI app"
                className="mt-2 w-full rounded-xl border border-[#dedfd8] bg-white px-3 py-3 text-sm font-normal text-[#29352f] outline-none focus:border-[#7d9c84]"
              />
            </label>
            {error && <p role="alert" className="mt-2 text-xs leading-5 text-[#a1392d]">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="mt-3 w-full rounded-full bg-[#bd604a] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#a94d39] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Submitting…" : "I have paid — submit for verification"}
            </button>
            <p className="mt-2 text-center text-[11px] leading-5 text-[#758078]">
              Submitting this report does not verify payment or confirm your stay. The host can respond only after admin verification.
            </p>
          </form>
        </>
      ) : (
        <div className="mt-3 rounded-xl bg-white p-4 text-sm leading-6 text-[#526058]">
          {status === "submitted" && (
            <>
              The admin is checking the transfer against the receiving account. Your booking is not confirmed yet.
              {booking.paymentSubmission?.transaction_reference && (
                <p className="mt-2 text-xs text-[#758078]">
                  Submitted reference: <strong>{booking.paymentSubmission.transaction_reference}</strong>
                </p>
              )}
            </>
          )}
          {status === "verified" && "The host has been notified and must still confirm your requested dates."}
          {status === "refund_pending" && "The booking was cancelled or declined. The admin will record the manual UPI refund here once processed."}
          {status === "refunded" && (
            <>
              The admin recorded your refund. Please allow your bank or UPI app time to reflect it.
              {booking.paymentSubmission?.refund_reference && (
                <p className="mt-2 text-xs text-[#758078]">
                  Refund reference: <strong>{booking.paymentSubmission.refund_reference}</strong>
                </p>
              )}
            </>
          )}
        </div>
      )}
      {notificationWarning && (
        <p role="status" className="mt-3 rounded-xl bg-[#fff9eb] p-3 text-xs leading-5 text-[#785c20]">
          {notificationWarning}
        </p>
      )}
    </section>
  );
}
