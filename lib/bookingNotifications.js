import { getSupabaseAdmin } from "@/lib/supabaseServer";
import { isGmailApiConfigured, sendGmailMessage } from "@/lib/gmailApi";

const ADMIN_EMAIL = "info.mehmaneasy@gmail.com";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function formatAmount(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatEmailDate(value) {
  if (!value) return "Not available";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function getDashboardUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL || "https://mehmaneasy-three.vercel.app";
  return new URL("/dashboard", configuredUrl).toString();
}

function getAdminUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL || "https://mehmaneasy-three.vercel.app";
  return new URL("/admin", configuredUrl).toString();
}

async function sendNotifications(messages) {
  if (!isGmailApiConfigured()) {
    console.error("Booking email notification was not sent: Gmail API OAuth is not configured.");
    return false;
  }

  const seen = new Set();
  let hasInvalidRecipient = false;
  const validMessages = messages.filter((message) => {
    const email = message.to?.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      hasInvalidRecipient = true;
      return false;
    }
    const normalizedEmail = email.toLowerCase();
    if (seen.has(normalizedEmail)) return false;
    seen.add(normalizedEmail);
    message.to = email;
    return true;
  });
  if (hasInvalidRecipient) {
    console.error("Some booking email recipients were missing or invalid.");
  }
  if (!validMessages.length) return false;

  const results = await Promise.allSettled(validMessages.map((message) => {
    const detailsHtml = message.details.map((item) =>
      `<tr><td style="padding:8px 12px;color:#65716a;border-bottom:1px solid #eeeee9">${escapeHtml(item.label)}</td>
      <td style="padding:8px 12px;color:#24302b;font-weight:600;border-bottom:1px solid #eeeee9">${escapeHtml(item.value)}</td></tr>`
    ).join("");
    const detailsText = message.details.map((item) => `${item.label}: ${item.value}`).join("\n");
    const actionHtml = message.action
      ? `<p style="margin:24px 0"><a href="${escapeHtml(message.action.url)}" style="background:#20372f;color:#fff;text-decoration:none;padding:12px 18px;border-radius:24px;font-weight:600">${escapeHtml(message.action.label)}</a></p>`
      : "";
    const html = `<div style="font-family:Arial,sans-serif;background:#f7f5f0;padding:32px">
      <div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e8e7e1;border-radius:16px;overflow:hidden">
        <div style="background:#20372f;padding:20px 26px;color:#fff;font-size:18px;font-weight:700">Mehmaan Easy</div>
        <div style="padding:26px;color:#24302b">
          <h1 style="font-size:22px;margin:0 0 12px">${escapeHtml(message.title)}</h1>
          <p style="font-size:14px;line-height:1.6;color:#526058">${escapeHtml(message.intro)}</p>
          <table role="presentation" style="width:100%;border-collapse:collapse;font-size:13px;margin-top:18px">${detailsHtml}</table>
          ${actionHtml}
          <p style="font-size:12px;line-height:1.6;color:#758078;margin:20px 0 0">
            This message relates to a booking on Mehmaan Easy. If you did not expect it, reply to this email for assistance.
          </p>
        </div>
      </div>
    </div>`;
    const text = `${message.title}\n\n${message.intro}\n\n${detailsText}\n\n${message.action ? `${message.action.label}: ${message.action.url}\n\n` : ""}This message relates to a booking on Mehmaan Easy.`;
    const safeSubject = message.subject.replace(/[\r\n]/g, " ").slice(0, 180);
    return sendGmailMessage({
      replyTo: process.env.GMAIL_EMAIL,
      to: message.to,
      subject: safeSubject,
      text,
      html,
    });
  }));
  const failures = results.filter((result) => result.status === "rejected");
  if (failures.length) {
    console.error("Booking email notification delivery failed:", {
      failed: failures.length,
      attempted: validMessages.length,
      errors: failures.map(({ reason }) => ({ code: reason?.code, name: reason?.name })),
    });
  }
  return failures.length === 0 && !hasInvalidRecipient;
}

async function loadBookingContext(bookingId) {
  const adminSupabase = getSupabaseAdmin();
  const { data: booking, error: bookingError } = await adminSupabase
    .from("bookings")
    .select("*")
    .eq("id", bookingId)
    .maybeSingle();
  if (bookingError) throw bookingError;
  if (!booking) throw new Error("Booking was not found for email notification.");

  const [contactsResult, hostResult, guestResult, propertyResult, submissionResult] = await Promise.all([
    adminSupabase.from("booking_private").select("*").eq("booking_id", bookingId).maybeSingle(),
    adminSupabase.from("profiles").select("name,email").eq("id", booking.host_id).maybeSingle(),
    adminSupabase.from("profiles").select("name,email").eq("id", booking.guest_id).maybeSingle(),
    adminSupabase.from("properties").select("title").eq("id", booking.property_id).maybeSingle(),
    adminSupabase
      .from("booking_payment_submissions")
      .select("amount,transaction_reference,proof_path,status,admin_note,refund_reference")
      .eq("booking_id", bookingId)
      .order("submitted_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  for (const result of [contactsResult, hostResult, guestResult, propertyResult, submissionResult]) {
    if (result.error) throw result.error;
  }
  return {
    booking,
    contact: contactsResult.data,
    host: hostResult.data,
    guest: guestResult.data,
    propertyTitle: propertyResult.data?.title || "Stay",
    submission: submissionResult.data,
  };
}

function bookingDetails(context, includeGuestPhone = false) {
  const { booking, contact, host, propertyTitle, submission } = context;
  return [
    { label: "Stay", value: propertyTitle },
    { label: "Guest", value: contact?.guest_name || context.guest?.name || "Guest" },
    { label: "Guest email", value: contact?.guest_email || context.guest?.email || "Not available" },
    ...(includeGuestPhone ? [{ label: "Guest phone", value: contact?.guest_phone || "Not provided" }] : []),
    { label: "Host", value: host?.name || "Host" },
    { label: "Host email", value: host?.email || "Not available" },
    { label: "Dates", value: `${formatEmailDate(booking.check_in)} – ${formatEmailDate(booking.check_out)}` },
    { label: "Guests", value: booking.guests },
    { label: "Booking total", value: formatAmount(booking.subtotal) },
    { label: "70% deposit to admin", value: formatAmount(booking.online_intended) },
    { label: "30% remaining at check-in", value: formatAmount(booking.offline_due) },
    ...(submission ? [{ label: "Payment report", value: submission.status }] : []),
    { label: "Booking reference", value: booking.id },
  ];
}

function bookingEmail({ to, subject, title, intro, details, action = "dashboard" }) {
  return {
    to,
    subject,
    title,
    intro,
    details,
    ...(action === "admin"
      ? { action: { label: "Open admin booking review", url: getAdminUrl() } }
      : action === "dashboard"
        ? { action: { label: "Open your booking dashboard", url: getDashboardUrl() } }
        : {}),
  };
}

export async function notifyBookingCreated(booking) {
  try {
    const context = await loadBookingContext(booking.id);
    const propertyTitle = context.propertyTitle;
    const safeDetails = bookingDetails(context);
    const adminDetails = bookingDetails(context, true);
    return await sendNotifications([
      bookingEmail({
        to: context.guest?.email,
        subject: `Booking request received · ${propertyTitle}`,
        title: "Your booking request is received",
        intro: "Your request is saved. The admin will verify your UPI deposit before the host can make a final decision. This email is not a booking confirmation.",
        details: safeDetails,
      }),
      bookingEmail({
        to: context.host?.email,
        subject: `New booking request · ${propertyTitle}`,
        title: "A guest requested this stay",
        intro: "A guest has requested the dates below. The admin will verify the deposit first; you can then review and respond from your dashboard. Guest mobile numbers are not shared with hosts.",
        details: safeDetails,
      }),
      bookingEmail({
        to: ADMIN_EMAIL,
        subject: `New booking request · ${propertyTitle}`,
        title: "New booking request for admin review",
        intro: "A guest has submitted a booking request. Review the guest details and coordinate payment verification before the host decision.",
        details: adminDetails,
        action: "admin",
      }),
    ]);
  } catch (error) {
    console.error("Booking was saved, but booking email context could not be resolved:", {
      code: error?.code,
      name: error?.name,
    });
    return false;
  }
}

export async function notifyBookingPaymentSubmitted(bookingId) {
  try {
    const context = await loadBookingContext(bookingId);
    const submission = context.submission;
    return await sendNotifications([
      bookingEmail({
        to: ADMIN_EMAIL,
        subject: `UPI payment report requires review · ${context.propertyTitle}`,
        title: "A guest reported a UPI payment",
        intro: "The guest has submitted payment proof. Verify the funds in the receiving account before marking the payment as verified.",
        details: [
          ...bookingDetails(context, true),
          { label: "Reported amount", value: formatAmount(submission?.amount) },
          {
            label: "Payment proof",
            value: submission?.transaction_reference
              ? `UPI transaction reference: ${submission.transaction_reference}`
              : submission?.proof_path ? "Screenshot uploaded; view it in the admin dashboard." : "Not available",
          },
        ],
        action: "admin",
      }),
    ]);
  } catch (error) {
    console.error("Payment report was saved, but admin email context could not be resolved:", {
      code: error?.code,
      name: error?.name,
    });
    return false;
  }
}

export async function notifyBookingPaymentReviewed(bookingId, action) {
  try {
    const context = await loadBookingContext(bookingId);
    const propertyTitle = context.propertyTitle;
    if (action === "verify") {
      const details = bookingDetails(context);
      return await sendNotifications([
        bookingEmail({
          to: context.guest?.email,
          subject: `Payment verified · ${propertyTitle}`,
          title: "Your deposit has been verified",
          intro: "The admin has confirmed receiving your reported UPI deposit. Your booking is still awaiting the host's final decision.",
          details,
        }),
        bookingEmail({
          to: context.host?.email,
          subject: `Payment verified; booking awaits your review · ${propertyTitle}`,
          title: "A booking is ready for your decision",
          intro: "The admin has verified the guest's deposit. Please review the request and confirm or decline it from your dashboard. The guest's mobile number remains private.",
          details,
        }),
        bookingEmail({
          to: ADMIN_EMAIL,
          subject: `Payment verified · ${propertyTitle}`,
          title: "Payment verified; host decision pending",
          intro: "The UPI deposit was marked as verified. The host can now make the final booking decision.",
          details: bookingDetails(context, true),
          action: "admin",
        }),
      ]);
    }

    return await sendNotifications([
      bookingEmail({
        to: context.guest?.email,
        subject: `Payment report needs attention · ${propertyTitle}`,
        title: "Please review your payment report",
        intro: context.submission?.admin_note || "The admin needs you to review the payment details before they can verify your deposit.",
        details: bookingDetails(context),
      }),
      bookingEmail({
        to: ADMIN_EMAIL,
        subject: `Payment report needs attention · ${propertyTitle}`,
        title: "Payment report requires guest follow-up",
        intro: "The payment was not verified. The guest has been asked to review the admin's note.",
        details: bookingDetails(context, true),
        action: "admin",
      }),
    ]);
  } catch (error) {
    console.error("Payment review was saved, but notification context could not be resolved:", {
      code: error?.code,
      name: error?.name,
    });
    return false;
  }
}

export async function notifyBookingTransition(booking, action, actorId) {
  try {
    const context = await loadBookingContext(booking.id);
    const propertyTitle = context.propertyTitle;
    const statusLabels = {
      confirm: "confirmed",
      decline: "declined",
      cancel: "cancelled",
      complete: "marked as completed",
    };
    const label = statusLabels[action] || context.booking.status;
    const guestTitle = action === "confirm" ? "Your booking is confirmed" : `Your booking was ${label}`;
    const guestIntro = action === "confirm"
      ? "The host has confirmed your stay. Your booking details are below. The remaining balance is due at check-in."
      : `The booking status has been updated: ${label}. Contact Mehmaan Easy if you need help.`;
    const hostIntro = action === "confirm"
      ? "You confirmed this stay. The guest has been notified."
      : `The booking status has been updated: ${label}.`;
    const messages = [
      bookingEmail({
        to: context.guest?.email,
        subject: `Booking ${label} · ${propertyTitle}`,
        title: guestTitle,
        intro: guestIntro,
        details: bookingDetails(context),
      }),
      bookingEmail({
        to: context.host?.email,
        subject: `Booking ${label} · ${propertyTitle}`,
        title: `Booking ${label}`,
        intro: hostIntro,
        details: bookingDetails(context),
      }),
      bookingEmail({
        to: ADMIN_EMAIL,
        subject: `Booking ${label} · ${propertyTitle}`,
        title: `Booking ${label}`,
        intro: `The booking status is now ${label}.`,
        details: bookingDetails(context, true),
        action: "admin",
      }),
    ];
    if (actorId && ![context.booking.host_id, context.booking.guest_id].includes(actorId)) {
      console.info("Booking status update was made by an admin.");
    }
    return await sendNotifications(messages);
  } catch (error) {
    console.error("Booking status was saved, but notification context could not be resolved:", {
      code: error?.code,
      name: error?.name,
    });
    return false;
  }
}

export async function notifyBookingPaymentRefunded(bookingId) {
  try {
    const context = await loadBookingContext(bookingId);
    const refundDetails = [
      ...bookingDetails(context),
      { label: "Refund status", value: "Marked refunded by admin" },
      { label: "Refund reference", value: context.submission?.refund_reference || "Not available" },
    ];
    return await sendNotifications([
      bookingEmail({
        to: context.guest?.email,
        subject: `Refund recorded · ${context.propertyTitle}`,
        title: "Your refund has been recorded",
        intro: "The admin has recorded the manual UPI refund. Please allow your bank or UPI app time to reflect it.",
        details: refundDetails,
      }),
      bookingEmail({
        to: context.host?.email,
        subject: `Booking refund recorded · ${context.propertyTitle}`,
        title: "Booking refund recorded",
        intro: "The admin recorded the refund for this cancelled or declined booking.",
        details: bookingDetails(context),
      }),
      bookingEmail({
        to: ADMIN_EMAIL,
        subject: `Refund recorded · ${context.propertyTitle}`,
        title: "Manual refund recorded",
        intro: "The refund record is complete.",
        details: [...bookingDetails(context, true), { label: "Refund reference", value: context.submission?.refund_reference || "Not available" }],
        action: "admin",
      }),
    ]);
  } catch (error) {
    console.error("Refund was recorded, but notification context could not be resolved:", {
      code: error?.code,
      name: error?.name,
    });
    return false;
  }
}

export async function notifyHostPayoutTransferred(payoutId) {
  try {
    const adminSupabase = getSupabaseAdmin();
    const { data: payout, error: payoutError } = await adminSupabase
      .from("host_payouts")
      .select("host_id,booking_id,amount,transfer_reference,paid_at")
      .eq("id", payoutId)
      .maybeSingle();
    if (payoutError) throw payoutError;
    if (!payout) return false;
    const [hostResult, bookingResult] = await Promise.all([
      adminSupabase.from("profiles").select("email").eq("id", payout.host_id).maybeSingle(),
      adminSupabase.from("bookings").select("property_id").eq("id", payout.booking_id).maybeSingle(),
    ]);
    if (hostResult.error) throw hostResult.error;
    if (bookingResult.error) throw bookingResult.error;
    let propertyTitle = "your completed stay";
    if (bookingResult.data?.property_id) {
      const { data: property, error: propertyError } = await adminSupabase
        .from("properties")
        .select("title")
        .eq("id", bookingResult.data.property_id)
        .maybeSingle();
      if (propertyError) throw propertyError;
      propertyTitle = property?.title || propertyTitle;
    }
    if (!hostResult.data?.email) return false;
    return await sendNotifications([{
      to: hostResult.data.email,
      subject: `Host payout transferred · ${propertyTitle}`,
      title: "Your host payout was marked as transferred",
      intro: "The admin recorded a bank transfer for your completed stay.",
      details: [
        { label: "Stay", value: propertyTitle },
        { label: "Amount", value: formatAmount(payout.amount) },
        { label: "Bank transfer reference", value: payout.transfer_reference },
        { label: "Transfer date", value: payout.paid_at },
      ],
      action: { label: "Open your dashboard", url: getDashboardUrl() },
    }]);
  } catch (error) {
    console.error("Payout was marked transferred, but host email could not be sent:", {
      code: error?.code,
      name: error?.name,
    });
    return false;
  }
}
