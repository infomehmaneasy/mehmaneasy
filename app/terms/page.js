import LegalDocument from "@/components/LegalDocument";

export const metadata = {
  title: "Terms & Conditions | Mehmaan Easy",
  description: "Terms for using the Mehmaan Easy stays and experiences marketplace.",
};

const sections = [
  {
    heading: "About the service",
    paragraphs: [
      "Mehmaan Easy provides an online marketplace to discover stays and experiences, submit booking requests, and communicate with hosts and the support team. Listings are supplied by hosts and may be reviewed before publication. A listing or booking request is not, by itself, a confirmed reservation.",
    ],
  },
  {
    heading: "Eligibility and accounts",
    paragraphs: [
      "You must be an adult legally able to enter into a contract to create an account, request a booking, or list a property. Keep your account details accurate and secure, and tell us promptly if you believe someone else has accessed your account. You are responsible for activity carried out through your account, subject to applicable law.",
    ],
  },
  {
    heading: "Guests and booking requests",
    paragraphs: [
      "A booking request is subject to date availability, the listing's rules, administrator verification of any requested deposit, and the host's decision. A request is confirmed only when the host confirms it through the service. Do not make travel plans on the assumption that a request is confirmed.",
      "The website currently requests a 70% deposit paid manually to the administrator by UPI, with the remaining 30% due at check-in. The exact amount shown for a booking is calculated from the listing and dates. The website is not a payment gateway, does not automatically collect or settle funds, and does not automatically transfer host payouts. A payment report is not verified until an administrator checks the receiving account.",
    ],
  },
  {
    heading: "Hosts and listings",
    paragraphs: [
      "Hosts are responsible for accurate listing details, prices, availability, photos, house and safety rules, cancellation terms, required permissions or licenses, and the condition and lawful operation of their property or experience. Hosts must honor confirmed bookings and comply with applicable laws and the terms displayed to guests.",
      "Hosts must not publish misleading, unlawful, discriminatory, or infringing material, or use guest information outside the purposes of a booking. A host must not treat a booking request as confirmed before the service shows it as confirmed.",
    ],
  },
  {
    heading: "Property rules and cancellations",
    paragraphs: [
      "Guests must review the property's house rules, safety information, check-in details, and cancellation policy before requesting a stay. The cancellation policy displayed for that listing applies to the booking, subject to applicable law. See the Cancellation & Refund Policy for the current process and limitations.",
    ],
  },
  {
    heading: "Acceptable use",
    items: [
      "Use the service lawfully and provide truthful account, booking, listing, and payment-reference information.",
      "Do not attempt to access another person's account or private information, interfere with the service, evade moderation, or submit malicious or fraudulent content.",
      "Respect hosts, guests, neighbors, property rules, and the privacy of other users.",
    ],
  },
  {
    heading: "Third-party services and availability",
    paragraphs: [
      "Sign-in providers, UPI apps, banks, live chat, and other external services are governed by their own terms. We do not control their availability or transaction handling. We may temporarily suspend or change parts of the website for maintenance, safety, or operational reasons.",
    ],
  },
  {
    heading: "Responsibility and applicable rights",
    paragraphs: [
      "We work to keep listing and booking information useful, but cannot independently guarantee every host statement, property condition, external payment-app action, or service-provider response. Nothing in these terms removes a right or responsibility that cannot lawfully be excluded. If an issue arises, contact support promptly so we can review the relevant listing or booking.",
    ],
  },
  {
    heading: "Changes and governing law",
    paragraphs: [
      "We may update these terms by posting a revised version with a new effective date. These terms are intended for the India-focused service and are subject to applicable Indian law. Any dispute will be handled by a competent forum under applicable law.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalDocument
      title="Terms & Conditions"
      introduction="These terms govern your use of the Mehmaan Easy website and marketplace. By using the service, you agree to follow these terms and the property-specific rules shown before you request a booking."
      sections={sections}
    />
  );
}
