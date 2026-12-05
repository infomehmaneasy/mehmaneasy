import LegalDocument from "@/components/LegalDocument";

export const metadata = {
  title: "Cancellation & Refund Policy | Mehmaan Easy",
  description: "Booking cancellations, UPI deposits, and manual refunds on Mehmaan Easy.",
};

const sections = [
  {
    heading: "The listing's policy applies",
    paragraphs: [
      "Each property displays a host-selected cancellation policy before you send a booking request. Review it before paying. If a listing's policy is unclear or conflicts with information given by the host, contact Mehmaan Easy and get written clarification before making a payment.",
    ],
  },
  {
    heading: "Policy types currently shown",
    items: [
      "Flexible: full refund until 1 day before check-in.",
      "Moderate: full refund until 5 days before check-in.",
      "Strict: partial refund for early cancellations. The website does not currently define a specific percentage or deadline for this option; ask the host or support team for written details before paying.",
      "Non-refundable: no refund after the booking is confirmed, subject to applicable law and any written exception agreed by the host or Mehmaan Easy.",
    ],
  },
  {
    heading: "A request is not a confirmed stay",
    paragraphs: [
      "A booking request is not confirmed until the administrator verifies any requested UPI deposit and the host confirms the request. Do not assume that dates are reserved while a request is awaiting review.",
      "Guests can cancel an eligible request or confirmed stay from the dashboard before the check-in date. If the stay has started or the dashboard does not allow cancellation, contact support as soon as possible.",
    ],
  },
  {
    heading: "UPI payments and refunds",
    paragraphs: [
      "Deposits are paid manually by the guest through an external UPI app to the UPI ID and amount shown for the booking. Mehmaan Easy does not process the transfer, operate a payment gateway, or automatically issue refunds.",
      "If a cancellation or host decision makes a refund due, the payment record may show that a refund is pending while an administrator arranges and records the external transfer. A refund is not complete until the funds have actually been sent; the administrator records a refund reference in the booking when available. Bank and UPI processing times are outside the website's control.",
      "For help, email info.mehmaneasy@gmail.com with your booking reference, the amount paid, and the UPI transaction reference. Do not send passwords, PINs, OTPs, or full bank credentials.",
    ],
  },
  {
    heading: "Host or platform cancellation",
    paragraphs: [
      "If a host declines a request or a confirmed stay cannot proceed, contact support with the booking reference. We will review the booking and any payment record and coordinate the applicable refund under the listing terms and applicable law. Refunds are handled manually.",
    ],
  },
  {
    heading: "Updates",
    paragraphs: [
      "This policy describes the current booking and payment workflow and may change as the service develops. The policy displayed for a specific listing at the time of booking should be kept for reference.",
    ],
  },
];

export default function CancellationRefundsPage() {
  return (
    <LegalDocument
      title="Cancellation & Refund Policy"
      introduction="This policy explains how cancellations and deposit refunds work on Mehmaan Easy. Refund eligibility depends on the cancellation policy displayed by the host for the specific property."
      sections={sections}
    />
  );
}
