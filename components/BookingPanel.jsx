"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, CheckCircle2, Download, MapPin, RefreshCw, Users, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import BookingPaymentCard from "@/components/BookingPaymentCard";

const STATUS_LABELS = {
  requested: "Awaiting payment verification",
  confirmed: "Confirmed",
  declined: "Not accepted",
  cancelled: "Cancelled",
  completed: "Completed",
};
const PAYMENT_LABELS = {
  not_collected: "No payment record",
  awaiting_payment: "Deposit due",
  submitted: "Awaiting admin verification",
  verified: "Deposit verified",
  action_required: "Guest action required",
  refund_pending: "Refund pending",
  refunded: "Refund recorded",
};

function formatDate(date) {
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function money(value) {
  return `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function printReceipt(booking) {
  const property = booking.property || {};
  const guest = booking.guest || {};
  const host = booking.host || {};
  const paymentReceiptLine = booking.payment_status === "verified"
    ? "70% deposit verified by admin · 30% balance due at check-in"
    : `Payment status: ${booking.payment_status || "not recorded"} · 30% balance due at check-in`;
  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) return;
  win.document.write(`<!doctype html>
  <html><head><title>Mehmaan Easy booking receipt</title>
  <style>
    body{margin:0;background:#e8eee9;font-family:Arial,sans-serif;color:#17352f}
    .receipt{width:820px;min-height:1060px;margin:24px auto;background:#17352f;color:#fff;padding:54px 64px;box-sizing:border-box}
    .top{display:flex;justify-content:space-between;align-items:flex-start}.brand{font-size:34px;font-weight:700}.brand em{color:#c8ad72}
    .invoice{font-family:Georgia,serif;font-size:54px;margin:26px 0}.pill{background:#fff;color:#17352f;border-radius:18px;padding:12px 18px;font-weight:700}
    .grid{display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:36px}.dates{display:grid;grid-template-columns:1fr 1fr;border:1px solid #c8ad72;padding:20px;margin-top:18px}
    table{width:100%;margin-top:38px;border-collapse:collapse;background:#fff;color:#17352f;border-radius:18px;overflow:hidden}th,td{padding:18px;text-align:right}th{text-align:right}th:first-child,td:first-child{text-align:left}
    .total{display:flex;justify-content:flex-end;margin-top:24px}.total div{min-width:360px}.row{display:flex;justify-content:space-between;padding:10px 0}.due{background:#fff;color:#17352f;border-radius:14px;padding:16px;margin-top:10px;font-weight:700}
    .foot{text-align:center;margin-top:44px}.foot strong{font-size:24px}@media print{body{background:#17352f}.receipt{margin:0}}
  </style></head><body><div class="receipt">
    <div class="top"><div><div class="pill">${property.stayTier || "LUXURY"} STAY</div><div class="invoice">INVOICE</div></div><div class="brand">MEHMAAN<br><em>easy</em></div></div>
    <div class="grid"><div><strong>ISSUE TO</strong><div style="font-size:24px;margin-top:14px">${guest.name || "Guest"} · ${booking.guests} guests</div></div><div style="text-align:right"><strong>DATE</strong><div style="font-size:22px;margin-top:14px">${new Date(booking.created_at || Date.now()).toLocaleDateString("en-IN")}</div></div></div>
    <div class="dates"><div><strong>CHECK IN</strong><div style="margin-top:10px">${formatDate(booking.check_in)}</div></div><div><strong>CHECK OUT</strong><div style="margin-top:10px">${formatDate(booking.check_out)}</div></div></div>
    <table><thead><tr><th>DESCRIPTION</th><th>NIGHTS / QTY</th><th>RATE</th><th>AMOUNT</th></tr></thead><tbody><tr><td>Accommodation Charges</td><td>${booking.nights}</td><td>${money(booking.nightly_rate)}</td><td>${money(booking.subtotal)}</td></tr></tbody></table>
    <div class="total"><div><div class="row"><span>SUBTOTAL</span><strong>${money(booking.subtotal)}</strong></div><div class="row"><span>ADVANCE PAID</span><strong>${money(booking.online_intended)}</strong></div><div class="due"><div class="row"><span>BALANCE DUE</span><strong>${money(booking.offline_due)}</strong></div></div></div></div>
    <div class="foot"><strong>Thank you for your booking</strong><p>${paymentReceiptLine}<br>Booking reference: ${booking.id}</p>${host.phone ? `<strong>${host.phone}</strong>` : ""}</div>
  </div><script>window.onload=()=>{window.print()}</script></body></html>`);
  win.document.close();
}

export default function BookingPanel({ direction, title, emptyTitle, emptyDetail, sharedData }) {
  const { user, fetchWithAuth } = useAuth();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [confirmBooking, setConfirmBooking] = useState(null);
  const [reviewConfirmation, setReviewConfirmation] = useState(null);
  const [paymentBusyId, setPaymentBusyId] = useState("");
  const [adminNotes, setAdminNotes] = useState({});
  const [refundReferences, setRefundReferences] = useState({});

  const loadBookings = useCallback(async (refresh = false) => {
    if (!user) {
      setLoading(false);
      return;
    }
    if (refresh) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const response = await fetchWithAuth("/api/bookings");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load bookings.");
      setBookings((data.bookings || []).filter((booking) => booking.direction === direction));
    } catch (loadError) {
      setError(loadError.message || "Unable to load bookings.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [direction, fetchWithAuth, user]);

  useEffect(() => {
    if (sharedData) return;
    if (user) loadBookings();
    else setLoading(false);
  }, [loadBookings, sharedData, user]);

  async function updateBooking(booking, action) {
    const confirmation = {
      decline: "Decline this booking request? The admin will need to refund any verified deposit.",
      cancel: ["submitted", "verified", "action_required"].includes(booking.payment_status)
        ? "Cancel this stay request? Any reported payment will need a manual refund by the admin."
        : "Cancel this stay request?",
      complete: "Mark this stay as completed?",
    }[action];
    if (confirmation && !window.confirm(confirmation)) return;
    setBusyId(booking.id);
    setError("");
    try {
      const response = await fetchWithAuth("/api/bookings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking.id, action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update this booking.");
      if (sharedData) await sharedData.refresh(true);
      else await loadBookings(true);
      if (data.notificationSent === false) {
        setError("The booking was updated, but email delivery could not be confirmed. Review the booking from the dashboard.");
      }
    } catch (updateError) {
      setError(updateError.message || "Unable to update this booking.");
    } finally {
      setBusyId("");
    }
  }

  async function reviewPayment(booking, action) {
    const note = adminNotes[booking.id] || "";
    const refundReference = refundReferences[booking.id] || "";
    if (action === "action_required" && note.trim().length < 5) {
      setError("Add a short, clear note explaining what the guest needs to correct.");
      return;
    }
    if (action === "verify" || action === "refund") {
      setReviewConfirmation({
        booking,
        action,
        note: note.trim(),
        refundReference: refundReference.trim(),
      });
      return;
    }

    await submitPaymentReview(booking, action, note.trim(), refundReference.trim());
  }

  async function submitPaymentReview(booking, action, note, refundReference) {
    setPaymentBusyId(booking.id);
    setError("");
    try {
      const response = await fetchWithAuth("/api/admin/bookings/payments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: booking.id,
          action,
          note,
          refundReference,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update the payment review.");
      if (sharedData) await sharedData.refresh(true);
      else await loadBookings(true);
      if (data.notificationSent === false) {
        setError("The payment review was saved, but email delivery could not be confirmed. The updated status is visible in the dashboard.");
      }
    } catch (reviewError) {
      setError(reviewError.message || "Unable to update the payment review.");
    } finally {
      setPaymentBusyId("");
    }
  }

  const visibleBookings = bookings.filter((booking) =>
    direction === "admin" || (direction === "guest" && booking.guest_id === user?.id) ||
    (direction === "host" && booking.host_id === user?.id)
  );
  const currentBookings = sharedData?.bookings || visibleBookings;
  const currentLoading = sharedData?.loading ?? loading;
  const currentError = sharedData?.error || error;
  const currentRefreshing = sharedData?.refreshing ?? refreshing;
  const refresh = sharedData ? () => sharedData.refresh(true) : () => loadBookings(true);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <section className="mt-10" aria-label={title}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{title}</h2>
          <p className="mt-1 text-xs text-[#758078]">
            The guest pays the 70% deposit to the admin by UPI. Admin verification is required before the host can approve.
          </p>
        </div>
        <button
          type="button"
          disabled={currentRefreshing || currentLoading}
          onClick={refresh}
          className="inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] px-3 py-2 text-xs font-semibold text-[#526058] disabled:opacity-50"
        >
          <RefreshCw size={14} className={currentRefreshing ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {currentError && (
        <p role="alert" className="mt-4 rounded-2xl bg-[#fff1ed] p-4 text-sm text-[#8d392c]">
          {currentError}
        </p>
      )}
      {currentLoading ? (
        <div className="mt-5 h-28 animate-pulse rounded-3xl bg-[#f0eee8]" />
      ) : currentBookings.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-dashed border-[#d8d5cc] bg-white px-6 py-9">
          <h3 className="font-semibold">{emptyTitle}</h3>
          <p className="mt-2 text-sm leading-6 text-[#758078]">{emptyDetail}</p>
          {direction === "guest" && (
            <Link href="/properties" className="mt-4 inline-flex text-sm font-semibold text-[#bd604a]">
              Explore stays
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-5 grid gap-4">
          {currentBookings.map((booking) => {
            const property = booking.property;
            const canCancel = booking.status === "requested" ||
              (booking.status === "confirmed" && booking.check_in > today);
            const canComplete = booking.status === "confirmed" && booking.check_out <= today;
            const otherPerson = direction === "guest" ? booking.host : booking.guest;

            return (
              <article key={booking.id} className="overflow-hidden rounded-3xl border border-[#e8e7e1] bg-white">
                <div className="grid md:grid-cols-[200px_1fr]">
                  <Link href={property ? `/property/${property.id}` : "/properties"} className="block min-h-40 bg-[#f0eee8]">
                    {property?.images?.[0] && (
                      <img src={property.images[0]} alt="" className="h-full min-h-40 w-full object-cover" />
                    )}
                  </Link>
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#bd604a]">
                          {direction === "host" ? "Guest request" : direction === "admin" ? "Booking oversight" : "Your trip"}
                        </p>
                        <h3 className="mt-1 text-lg font-semibold text-[#29352f]">
                          {property?.title || "Stay"}
                        </h3>
                      </div>
                      <span className="rounded-full bg-[#f7f5f1] px-3 py-1.5 text-xs font-semibold text-[#526058]">
                        {STATUS_LABELS[booking.status] || booking.status}
                      </span>
                    </div>
                    <p className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#65716a]">
                      <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} />{formatDate(booking.check_in)} – {formatDate(booking.check_out)} · {booking.nights} nights</span>
                      <span className="inline-flex items-center gap-1.5"><Users size={14} />{booking.guests} guests</span>
                      {property?.city && <span className="inline-flex items-center gap-1.5"><MapPin size={14} />{property.city}</span>}
                    </p>
                    <div className="mt-4 grid gap-1 border-t border-[#eeeeea] pt-3 text-xs text-[#526058] sm:grid-cols-2">
                      <p>Stay subtotal <strong className="text-[#29352f]">{money(booking.subtotal)}</strong></p>
                      <p>70% deposit to admin: <strong className="text-[#29352f]">{money(booking.online_intended)}</strong></p>
                      <p>30% remaining at check-in: <strong className="text-[#29352f]">{money(booking.offline_due)}</strong></p>
                      <p className="font-semibold text-[#8b5a18]">{PAYMENT_LABELS[booking.payment_status] || "Payment status unavailable"}</p>
                    </div>
                    {booking.host_note && (
                      <p className="mt-3 rounded-xl bg-[#f7f5f1] p-3 text-xs leading-5 text-[#526058]">
                        Host note: {booking.host_note}
                      </p>
                    )}
                    {booking.status === "confirmed" || booking.status === "completed" ? (
                      <>
                        <div className="mt-4 grid gap-2 rounded-xl bg-[#edf5ef] p-3 text-xs leading-5 text-[#376247] sm:grid-cols-2">
                          {property?.address && <p><strong>Stay address:</strong> {property.address}{property.pincode ? `, ${property.pincode}` : ""}</p>}
                          {otherPerson?.name && <p><strong>{direction === "guest" ? "Host" : "Guest"}:</strong> {otherPerson.name}</p>}
                          {otherPerson?.phone && <p><strong>Contact:</strong> <a className="underline" href={`tel:${otherPerson.phone}`}>{otherPerson.phone}</a></p>}
                          {otherPerson?.email && <p><strong>Email:</strong> <a className="underline" href={`mailto:${otherPerson.email}`}>{otherPerson.email}</a></p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => printReceipt(booking)}
                          className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] px-4 py-2 text-xs font-semibold text-[#34433b]"
                        >
                          <Download size={14} /> Download / print receipt
                        </button>
                      </>
                    ) : null}
                    {direction === "guest" && booking.status === "requested" && (
                      <BookingPaymentCard
                        booking={booking}
                        onUpdated={(updatedBooking) => {
                          setBookings((current) => current.map((item) =>
                            item.id === booking.id ? { ...item, ...updatedBooking } : item
                          ));
                          if (sharedData?.refresh) sharedData.refresh(true);
                        }}
                      />
                    )}
                    {direction === "host" && booking.status === "requested" && (
                      booking.payment_status === "verified" ? (
                        <div className="mt-4 flex flex-wrap gap-2">
                          <button type="button" disabled={busyId === booking.id} onClick={() => setConfirmBooking(booking)} className="rounded-full bg-[#20372f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">Review & confirm stay</button>
                          <button type="button" disabled={busyId === booking.id} onClick={() => updateBooking(booking, "decline")} className="rounded-full border border-[#e5c6bb] px-4 py-2 text-xs font-semibold text-[#8d392c] disabled:opacity-50">Decline request</button>
                        </div>
                      ) : (
                        <p className="mt-4 rounded-xl bg-[#f7f5f1] p-3 text-xs leading-5 text-[#65716a]">
                          Host approval is locked until the admin verifies the deposit. Guest mobile details are kept private.
                        </p>
                      )
                    )}
                    {direction === "host" && canComplete && (
                      <button type="button" disabled={busyId === booking.id} onClick={() => updateBooking(booking, "complete")} className="mt-4 rounded-full border border-[#d8d9d2] px-4 py-2 text-xs font-semibold text-[#526058] disabled:opacity-50">Mark stay completed</button>
                    )}
                    {direction === "guest" && canCancel && (
                      <button type="button" disabled={busyId === booking.id} onClick={() => updateBooking(booking, "cancel")} className="mt-4 rounded-full border border-[#e5c6bb] px-4 py-2 text-xs font-semibold text-[#8d392c] disabled:opacity-50">Cancel request</button>
                    )}
                    {direction === "admin" && (
                      <div className="mt-4 grid gap-2 rounded-xl bg-[#f7f5f1] p-3 text-xs leading-5 text-[#526058] sm:grid-cols-2">
                        <p><strong>Booking reference:</strong> {booking.id}</p>
                        <p><strong>Request received:</strong> {booking.created_at ? new Date(booking.created_at).toLocaleString("en-IN") : "—"}</p>
                        <p><strong>Guest:</strong> {booking.guest?.name || "—"} · {booking.guest?.email || "—"} · {booking.guest?.phone || "—"}</p>
                        <p><strong>Host:</strong> {booking.host?.name || "—"} · {booking.host?.email || "—"} · {booking.host?.phone || "—"}</p>
                        <p><strong>Listing ID:</strong> {booking.property_id}</p>
                        {booking.property?.address && <p><strong>Property address:</strong> {booking.property.address}{booking.property.pincode ? `, ${booking.property.pincode}` : ""}</p>}
                        {booking.property?.tourismLicenseId && <p><strong>Tourism license ID:</strong> {booking.property.tourismLicenseId}</p>}
                        <p><strong>Payment:</strong> {booking.payment_status || "not collected"} · {booking.currency || "INR"}</p>
                        {booking.paymentSubmission && (
                          <>
                            <p><strong>Reported amount:</strong> {money(booking.paymentSubmission.amount)}</p>
                            <p><strong>UPI transaction reference:</strong> {booking.paymentSubmission.transaction_reference || "Screenshot submitted"}</p>
                            {booking.paymentSubmission.proofImageUrl && (
                              <div className="sm:col-span-2">
                                <a
                                  href={booking.paymentSubmission.proofImageUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex rounded-full border border-[#d8d9d2] px-3 py-2 text-xs font-semibold text-[#34433b]"
                                >
                                  View payment screenshot
                                </a>
                                <a
                                  href={booking.paymentSubmission.proofImageUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-3 block w-fit overflow-hidden rounded-xl border border-[#dedfd8]"
                                >
                                  <img
                                    src={booking.paymentSubmission.proofImageUrl}
                                    alt="Guest payment screenshot"
                                    className="max-h-72 max-w-full object-contain"
                                  />
                                </a>
                              </div>
                            )}
                            <p><strong>Report submitted:</strong> {booking.paymentSubmission.submitted_at ? new Date(booking.paymentSubmission.submitted_at).toLocaleString("en-IN") : "—"}</p>
                            {booking.paymentSubmission.admin_note && <p className="sm:col-span-2"><strong>Admin note:</strong> {booking.paymentSubmission.admin_note}</p>}
                          </>
                        )}
                        <p><strong>Listing:</strong> {booking.property?.propertyType || "Stay"} · {booking.property?.stayTier || booking.property?.category || "Unassigned"} · Capacity {booking.property?.capacity || "—"}</p>
                        {booking.property?.description && <p className="sm:col-span-2"><strong>Property description:</strong> {booking.property.description}</p>}
                        {booking.property?.amenities?.length > 0 && <p className="sm:col-span-2"><strong>Amenities:</strong> {booking.property.amenities.join(", ")}</p>}
                        {booking.guest_note && <p><strong>Guest note:</strong> {booking.guest_note}</p>}
                        {booking.host_note && <p><strong>Host note:</strong> {booking.host_note}</p>}
                        {booking.payment_status === "submitted" && booking.paymentSubmission?.status === "submitted" && (
                          <div className="mt-3 grid gap-2 sm:col-span-2">
                            <label className="text-xs font-semibold text-[#526058]">
                              Admin note (required only when requesting a correction)
                              <textarea
                                value={adminNotes[booking.id] || ""}
                                onChange={(event) => setAdminNotes((current) => ({ ...current, [booking.id]: event.target.value }))}
                                maxLength={500}
                                rows={2}
                                className="mt-1 w-full rounded-xl border border-[#dedfd8] bg-white p-3 text-sm font-normal text-[#29352f]"
                              />
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <button type="button" disabled={paymentBusyId === booking.id} onClick={() => reviewPayment(booking, "verify")} className="rounded-full bg-[#20372f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
                                {paymentBusyId === booking.id ? "Saving…" : "Verify payment received"}
                              </button>
                              <button type="button" disabled={paymentBusyId === booking.id} onClick={() => reviewPayment(booking, "action_required")} className="rounded-full border border-[#d8d9d2] px-4 py-2 text-xs font-semibold text-[#526058] disabled:opacity-50">
                                Request correction
                              </button>
                            </div>
                          </div>
                        )}
                        {booking.payment_status === "refund_pending" && (
                          <div className="mt-3 grid gap-2 sm:col-span-2">
                            <label className="text-xs font-semibold text-[#526058]">
                              Refund transaction reference
                              <input
                                value={refundReferences[booking.id] || ""}
                                onChange={(event) => setRefundReferences((current) => ({ ...current, [booking.id]: event.target.value }))}
                                maxLength={120}
                                className="mt-1 w-full rounded-xl border border-[#dedfd8] bg-white p-3 text-sm font-normal text-[#29352f]"
                              />
                            </label>
                            <button type="button" disabled={paymentBusyId === booking.id} onClick={() => reviewPayment(booking, "refund")} className="w-fit rounded-full bg-[#20372f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50">
                              {paymentBusyId === booking.id ? "Saving…" : "Record refund sent"}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <AnimatePresence>
        {reviewConfirmation && (
          <motion.div
            className="fixed inset-0 z-[220] flex items-center justify-center bg-[#14231e]/55 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setReviewConfirmation(null)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="payment-review-title"
              className="w-full max-w-md rounded-3xl border border-[#e8e7e1] bg-[#fffdf9] p-6 shadow-2xl sm:p-8"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf5ef] text-[#376247]">
                <CheckCircle2 size={24} />
              </div>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-[#bd604a]">
                Admin payment review
              </p>
              <h2 id="payment-review-title" className="mt-2 text-2xl font-semibold tracking-tight text-[#29352f]">
                {reviewConfirmation.action === "verify" ? "Verify this deposit?" : "Record this refund?"}
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#526058]">
                {reviewConfirmation.action === "verify"
                  ? `Confirm only after ${money(reviewConfirmation.booking.paymentSubmission?.amount || reviewConfirmation.booking.online_intended)} is visible in the admin receiving account. This will notify the guest and unlock the host's decision.`
                  : "Confirm only after the refund has been sent to the guest. The refund reference will be saved and the guest will be notified."}
              </p>
              <div className="mt-5 rounded-2xl border border-[#e8e7e1] bg-[#f7f5f1] p-4 text-sm text-[#526058]">
                <p className="font-semibold text-[#29352f]">{reviewConfirmation.booking.property?.title || "Stay"}</p>
                <p className="mt-1">Booking reference: {reviewConfirmation.booking.id}</p>
                {reviewConfirmation.action === "refund" && reviewConfirmation.refundReference && (
                  <p className="mt-1">Refund reference: {reviewConfirmation.refundReference}</p>
                )}
              </div>
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setReviewConfirmation(null)}
                  className="rounded-full border border-[#d8d9d2] px-5 py-3 text-sm font-semibold text-[#34433b] transition hover:bg-[#f7f5f1]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={paymentBusyId === reviewConfirmation.booking.id}
                  onClick={() => {
                    const confirmation = reviewConfirmation;
                    setReviewConfirmation(null);
                    submitPaymentReview(
                      confirmation.booking,
                      confirmation.action,
                      confirmation.note,
                      confirmation.refundReference
                    );
                  }}
                  className="rounded-full bg-[#20372f] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#2d4a40] disabled:opacity-50"
                >
                  {paymentBusyId === reviewConfirmation.booking.id
                    ? "Saving…"
                    : reviewConfirmation.action === "verify" ? "Verify payment" : "Record refund"}
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {confirmBooking && (
          <motion.div
            className="fixed inset-0 z-[210] flex items-center justify-center bg-[#14231e]/55 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setConfirmBooking(null)}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="confirm-stay-title"
              className="w-full max-w-md rounded-3xl border border-[#e8e7e1] bg-[#fffdf9] p-6 shadow-2xl sm:p-8"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf5ef] text-[#376247]">
                  <CheckCircle2 size={24} />
                </div>
                <button
                  type="button"
                  aria-label="Close confirmation"
                  onClick={() => setConfirmBooking(null)}
                  className="rounded-full p-2 text-[#65716a] transition hover:bg-[#f0eee8] hover:text-[#29352f]"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.16em] text-[#bd604a]">
                Host decision
              </p>
              <h2 id="confirm-stay-title" className="mt-2 text-2xl font-semibold tracking-tight text-[#29352f]">
                Confirm {confirmBooking.property?.title || "this stay"}?
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#526058]">
                The admin has verified the guest&apos;s 70% deposit. Confirming reserves the dates, notifies the guest, and leaves the remaining 30% due at check-in.
              </p>
              <div className="mt-5 rounded-2xl border border-[#e8e7e1] bg-[#f7f5f1] p-4 text-sm text-[#526058]">
                <p className="font-semibold text-[#29352f]">
                  {formatDate(confirmBooking.check_in)} – {formatDate(confirmBooking.check_out)}
                </p>
                <p className="mt-1">{confirmBooking.guests} guests · {confirmBooking.nights} nights</p>
                <p className="mt-2 border-t border-[#e2dfd7] pt-2">
                  Stay subtotal <strong className="text-[#29352f]">{money(confirmBooking.subtotal)}</strong>
                </p>
              </div>
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setConfirmBooking(null)}
                  className="rounded-full border border-[#d8d9d2] px-5 py-3 text-sm font-semibold text-[#34433b] transition hover:bg-[#f7f5f1]"
                >
                  Review later
                </button>
                <button
                  type="button"
                  disabled={busyId === confirmBooking.id}
                  onClick={() => {
                    const booking = confirmBooking;
                    setConfirmBooking(null);
                    updateBooking(booking, "confirm");
                  }}
                  className="rounded-full bg-[#20372f] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#2d4a40] disabled:opacity-50"
                >
                  {busyId === confirmBooking.id ? "Confirming…" : "Confirm stay request"}
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
