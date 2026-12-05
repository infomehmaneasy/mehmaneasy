import LegalDocument from "@/components/LegalDocument";

export const metadata = {
  title: "Privacy Policy | Mehmaan Easy",
  description: "How Mehmaan Easy collects, uses, and protects personal information.",
};

const sections = [
  {
    heading: "Information we collect",
    paragraphs: [
      "When you create an account, we collect details such as your name, email address, phone number, city or place, pincode, and account role. If you sign in with Google, Google provides account information needed to authenticate you.",
      "When you use the marketplace, we may process booking dates, guest counts, listing and enquiry details, messages, payment transaction references, payment and refund status, and support requests. Hosts may also provide listing photos, descriptions, prices, availability, house and safety rules, cancellation terms, property address and map location, optional tourism-license details, and payout bank or UPI details.",
    ],
  },
  {
    heading: "How we use information",
    items: [
      "Create and secure accounts, display listings, and operate guest, host, and administrator dashboards.",
      "Process booking requests, share necessary booking details with the host, verify manually reported UPI deposits, record refunds, and coordinate manually recorded host payouts.",
      "Respond to enquiries, provide customer support, send booking and account-related notifications, review listings, prevent misuse, and meet legal obligations.",
    ],
  },
  {
    heading: "When information is shared",
    paragraphs: [
      "Information is shared with the host, guest, or administrator when needed to manage a listing or booking. Hosts do not receive a guest's phone number before confirmation. Confirmed booking participants and authorized administrators may receive private stay or contact details needed for the stay. Administrators can access information required to operate and support the service.",
      "We use service providers to run the website, including Supabase for authentication, database, and image storage; Google for optional sign-in and email delivery; and Tawk.to for live chat. These providers process information under their own privacy terms. Their infrastructure may process or store information in locations outside your country.",
    ],
  },
  {
    heading: "Payments",
    paragraphs: [
      "The website does not process card payments or operate a payment gateway. Guests make any requested deposit directly through an external UPI app. We store the booking amount, transaction reference supplied by the guest, and the review or refund status; we do not receive card credentials through this booking flow. Payment apps and banks handle their own transaction data under their terms.",
    ],
  },
  {
    heading: "Cookies, local storage, and live chat",
    paragraphs: [
      "The site uses browser storage for necessary session and interface functions, such as authentication state, theme and workspace preferences, and saved-stay preferences. The Tawk.to chat widget is a third-party service and may use its own cookies or similar technologies. The app does not currently use a separate advertising or analytics tracker.",
    ],
  },
  {
    heading: "Retention and security",
    paragraphs: [
      "We retain information for as long as needed to provide the service, administer bookings and payments, resolve disputes, maintain security, and meet legal or accounting requirements. Access to private listing, booking, and payout information is restricted by account roles. No online service can guarantee absolute security.",
    ],
  },
  {
    heading: "Your choices and requests",
    paragraphs: [
      "You can update profile and listing information through the relevant account tools. You may contact us to request access to, correction of, or deletion of personal information, or to raise a privacy concern. We may need to retain certain records where required for legal, payment, security, or dispute-resolution purposes. We will handle requests subject to applicable law and identity verification.",
    ],
  },
  {
    heading: "Children",
    paragraphs: [
      "Accounts and bookings must be created by an adult legally able to enter into a contract. Children may stay only when accompanied and supervised by a responsible adult, subject to the property's rules. Do not create an account for a child.",
    ],
  },
  {
    heading: "Updates",
    paragraphs: [
      "We may update this policy as the service or applicable law changes. The effective date above identifies the current version. Material changes will be posted on this page.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalDocument
      title="Privacy Policy"
      introduction="This policy explains how Mehmaan Easy handles personal information when you browse stays, create an account, contact a host, make a booking request, or use support features."
      sections={sections}
    />
  );
}
