"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { motion } from "framer-motion";
import Link from "next/link";
import {
  BadgeCheck,
  Bath,
  BedDouble,
  CalendarDays,
  CheckCircle,
  Clock3,
  Heart,
  MapPin,
  Users,
  X,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import PropertyMap from "@/components/PropertyMap";
import BookingPaymentCard, { getUpiUrl } from "@/components/BookingPaymentCard";
import { useAuth } from "@/context/AuthContext";
import { openTawkChat } from "@/components/TawkChatWidget";

const PHONE_COUNTRY_CODES = [
  { country: "India", code: "+91" },
  { country: "Australia", code: "+61" },
  { country: "Bangladesh", code: "+880" },
  { country: "Canada", code: "+1" },
  { country: "France", code: "+33" },
  { country: "Germany", code: "+49" },
  { country: "Indonesia", code: "+62" },
  { country: "Ireland", code: "+353" },
  { country: "Italy", code: "+39" },
  { country: "Japan", code: "+81" },
  { country: "Malaysia", code: "+60" },
  { country: "Nepal", code: "+977" },
  { country: "Netherlands", code: "+31" },
  { country: "New Zealand", code: "+64" },
  { country: "Oman", code: "+968" },
  { country: "Pakistan", code: "+92" },
  { country: "Qatar", code: "+974" },
  { country: "Saudi Arabia", code: "+966" },
  { country: "Singapore", code: "+65" },
  { country: "South Africa", code: "+27" },
  { country: "Sri Lanka", code: "+94" },
  { country: "Thailand", code: "+66" },
  { country: "United Arab Emirates", code: "+971" },
  { country: "United Kingdom", code: "+44" },
  { country: "United States", code: "+1" },
];

function splitPhoneNumber(value) {
  const phone = String(value || "").trim();
  const country = [...PHONE_COUNTRY_CODES]
    .sort((left, right) => right.code.length - left.code.length)
    .find(({ code }) => phone.startsWith(code));
  if (!country) {
    return { countryCode: "+91", number: phone.replace(/\D/g, "") };
  }
  return {
    countryCode: country.code,
    number: phone.slice(country.code.length).replace(/\D/g, ""),
  };
}

export default function PropertyDetailPage() {
  const { id } = useParams();
  const { user, profile, getAccessToken, loading: authLoading } = useAuth();
  const [property, setProperty] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeImg, setActiveImg] = useState(0);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(2);
  const [phoneCountryCode, setPhoneCountryCode] = useState("+91");
  const [guestPhone, setGuestPhone] = useState("");
  const [requestingBooking, setRequestingBooking] = useState(false);
  const [bookingError, setBookingError] = useState("");
  const [bookingResult, setBookingResult] = useState(null);
  const [bookingNotificationSent, setBookingNotificationSent] = useState(false);
  const [hasBookedProperty, setHasBookedProperty] = useState(false);
  const [similarProperties, setSimilarProperties] = useState([]);
  const [similarLoading, setSimilarLoading] = useState(true);
  const [similarError, setSimilarError] = useState("");
  const [chatError, setChatError] = useState("");

  useEffect(() => {
    if (!profile?.phone || guestPhone) return;
    const parsedPhone = splitPhoneNumber(profile.phone);
    setPhoneCountryCode(parsedPhone.countryCode);
    setGuestPhone(parsedPhone.number);
  }, [profile?.phone, guestPhone]);

  useEffect(() => {
    if (!id) return;
    const storageKey = `booking-draft:${id}`;
    const storedDraft = window.sessionStorage.getItem(storageKey);
    if (!storedDraft) return;
    try {
      const draft = JSON.parse(storedDraft);
      if (typeof draft.checkIn === "string") setCheckIn(draft.checkIn);
      if (typeof draft.checkOut === "string") setCheckOut(draft.checkOut);
      if (Number.isInteger(draft.guests) && draft.guests > 0) setGuests(draft.guests);
      if (typeof draft.guestPhone === "string") {
        const parsedPhone = splitPhoneNumber(draft.guestPhone);
        setPhoneCountryCode(
          typeof draft.phoneCountryCode === "string" &&
            PHONE_COUNTRY_CODES.some(({ code }) => code === draft.phoneCountryCode)
            ? draft.phoneCountryCode
            : parsedPhone.countryCode
        );
        setGuestPhone(
          typeof draft.phoneNumber === "string" ? draft.phoneNumber : parsedPhone.number
        );
      }
    } catch (draftError) {
      console.error("Could not restore the booking draft:", draftError);
      window.sessionStorage.removeItem(storageKey);
    }
  }, [id]);

  useEffect(() => {
    if (!property || authLoading || window.location.hash !== "#booking-guest-details") return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById("booking-guest-details")?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [authLoading, id, property]);

  useEffect(() => {
    if (!galleryOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === "Escape") setGalleryOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [galleryOpen]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    async function loadProperty() {
      try {
        const response = await fetch(`/api/properties/${id}`);
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "This stay could not be found.");
        }
        if (active) setProperty(data.property);
      } catch (loadError) {
        if (active) setError(loadError.message || "Unable to load this stay.");
      } finally {
        if (active) setLoading(false);
      }
    }

    if (id) loadProperty();
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!property || authLoading) return;
    let active = true;
    async function loadSimilarProperties() {
      setSimilarLoading(true);
      setSimilarError("");
      try {
        const params = new URLSearchParams();
        if (property.stayTier) params.set("stayTier", property.stayTier);
        const response = await fetch(`/api/properties?${params.toString()}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load similar stays.");

        let alreadyBooked = false;
        if (user) {
          const token = await getAccessToken();
          const bookingsResponse = await fetch("/api/bookings", {
            headers: { Authorization: `Bearer ${token}` },
          });
          const bookingsData = await bookingsResponse.json();
          if (!bookingsResponse.ok) {
            throw new Error(bookingsData.error || "Unable to check your booking history.");
          }
          alreadyBooked = (bookingsData.bookings || []).some((booking) =>
            booking.guest_id === user.id &&
            booking.property_id === (property.id || property._id) &&
            ["requested", "confirmed", "completed"].includes(booking.status)
          );
        }

        if (active) {
          setHasBookedProperty(alreadyBooked);
          setSimilarProperties(
            (data.properties || [])
              .filter((item) => (item.id || item._id) !== (property.id || property._id))
              .sort((a, b) => Number(b.city?.toLowerCase() === property.city?.toLowerCase()) -
                Number(a.city?.toLowerCase() === property.city?.toLowerCase()))
              .slice(0, 4)
          );
        }
      } catch (loadError) {
        console.error("Unable to load similar stays or booking history:", loadError);
        if (active) setSimilarError(loadError.message || "Unable to load similar stays.");
      } finally {
        if (active) setSimilarLoading(false);
      }
    }
    loadSimilarProperties();
    return () => {
      active = false;
    };
  }, [authLoading, getAccessToken, property, user]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#fffdf9]">
        <Navbar />
        <div className="mx-auto max-w-5xl px-5 py-40 text-center text-[#65716a]">
          Loading stay details…
        </div>
      </main>
    );
  }

  if (!property) {
    return (
      <main className="min-h-screen bg-[#fffdf9] text-[#24302b]">
        <Navbar />
        <div className="mx-auto max-w-2xl px-5 py-40 text-center">
          <h1 className="text-3xl font-semibold">Stay not available</h1>
          <p className="mt-3 text-sm text-[#65716a]">
            {error || "This listing may have been removed or is still being reviewed."}
          </p>
        </div>
      </main>
    );
  }

  const images = property.images?.length ? property.images : [];
  const galleryImages = images
    .map((image, index) => ({ image, index }))
    .filter(({ index }) => index !== activeImg)
    .slice(0, 4);
  const priceBasis =
    property.priceBasis || (property.category === "Rental" ? "month" : "listing");
  const tripDatesValid =
    (!checkIn && !checkOut) ||
    (!!checkIn && !!checkOut && new Date(checkOut) > new Date(checkIn));
  const today = new Date().toISOString().slice(0, 10);
  const datesAreFuture = !!checkIn && !!checkOut && checkIn >= today && tripDatesValid;
  const nights =
    checkIn && checkOut && tripDatesValid
      ? (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) /
        86_400_000
      : 0;
  const nightlyRate = Number(property.price);
  const cleaningFee = Number(property.cleaningFee) || 0;
  const guestPricing = property.extraGuestPricing || {};
  const extraGuestPerNight = guestPricing.enabled
    ? Math.max(0, guests - Number(guestPricing.baseGuests || 1)) * Number(guestPricing.extraGuestFee || 0)
    : 0;
  const nightlyAmounts = checkIn && checkOut && tripDatesValid
    ? Array.from({ length: nights }, (_, index) => {
      const date = new Date(`${checkIn}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + index);
      const weekendRate = Number(property.weekendPrice);
      return date.getUTCDay() === 0 || date.getUTCDay() === 6
        ? weekendRate > 0 ? weekendRate : nightlyRate
        : nightlyRate;
    })
    : [];
  const accommodationTotal = nightlyAmounts.reduce((total, rate) => total + rate, 0);
  const extraGuestTotal = extraGuestPerNight * nights;
  const discounts = property.discounts || {};
  const stayDiscount = nights >= 28
    ? Number(discounts.monthly || 0)
    : nights >= 7 ? Number(discounts.weekly || 0) : 0;
  const lastMinuteDiscount = checkIn && checkIn <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
    ? Number(discounts.lastMinute || 0)
    : 0;
  const discountPercent = Math.max(stayDiscount, lastMinuteDiscount);
  const discountTotal = Math.round((accommodationTotal + extraGuestTotal) * discountPercent) / 100;
  const estimatedTotal = accommodationTotal + extraGuestTotal - discountTotal + cleaningFee;
  const minimumNights = Number(property.minimumNights || 1);
  const meetsMinimumStay = nights === 0 || nights >= minimumNights;
  const canRequestBooking = priceBasis === "night";
  function saveBookingDraft() {
    window.sessionStorage.setItem(`booking-draft:${id}`, JSON.stringify({
      checkIn,
      checkOut,
      guests,
      phoneCountryCode,
      phoneNumber: guestPhone,
      guestPhone,
    }));
  }

  async function submitBookingRequest(event) {
    event.preventDefault();
    setBookingError("");
    if (!user) {
      saveBookingDraft();
      window.location.assign(`/login?next=${encodeURIComponent(`/property/${id}#booking-guest-details`)}`);
      return;
    }
    if (!datesAreFuture) {
      setBookingError("Choose valid future check-in and check-out dates.");
      return;
    }
    if (!canRequestBooking) {
      setBookingError("This listing needs a nightly rate before an online request can be created. Ask support for a quote.");
      return;
    }
    setRequestingBooking(true);
    try {
      const token = await getAccessToken();
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          propertyId: property.id || property._id,
          checkIn,
          checkOut,
          guests,
          phone: `${phoneCountryCode}${guestPhone.replace(/\D/g, "")}`,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to request this stay.");
      window.sessionStorage.removeItem(`booking-draft:${id}`);
      setBookingResult(data.booking);
      setBookingNotificationSent(data.notificationSent === true);
      setHasBookedProperty(true);
    } catch (requestError) {
      setBookingError(requestError.message || "Unable to request this stay.");
    } finally {
      setRequestingBooking(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#fffdf9] text-[#24302b]">
      <Navbar />
      <section className="mx-auto max-w-[1200px] px-5 pb-20 pt-32 sm:px-8">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          {images.length > 0 ? (
            <div className={`relative mt-1 grid gap-2 overflow-hidden rounded-[24px] bg-[#eeeae2] md:h-[430px] ${images.length > 1 ? "md:grid-cols-[1.3fr_1fr]" : "md:grid-cols-1"}`}>
              <button
                type="button"
                onClick={() => setActiveImg((activeImg + 1) % images.length)}
                className="relative h-[280px] overflow-hidden md:h-full"
                aria-label="Show next property photo"
              >
                <img
                  src={images[activeImg] || images[0]}
                  alt={property.title}
                  className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.02]"
                />
                <span className="absolute bottom-4 left-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white">
                  {activeImg + 1} / {images.length}
                </span>
              </button>
              {galleryImages.length > 0 && (
                <div
                  className={`hidden min-h-0 gap-2 md:grid ${
                    galleryImages.length === 1
                      ? "grid-cols-1 grid-rows-1"
                      : galleryImages.length === 2
                        ? "grid-cols-1 grid-rows-2"
                        : "grid-cols-2 grid-rows-2"
                  }`}
                >
                  {galleryImages.map(({ image, index }, galleryIndex) => (
                    <button
                      type="button"
                      key={`${image}-${index}`}
                      onClick={() => setActiveImg(index)}
                      className={`relative min-h-0 overflow-hidden ${
                        galleryImages.length === 3 && galleryIndex === 2
                          ? "col-span-2"
                          : ""
                      }`}
                      aria-label={`View property photo ${index + 1}`}
                    >
                      <img
                        src={image}
                        alt={`${property.title}, photo ${index + 1}`}
                        className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.04]"
                      />
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="absolute bottom-4 right-4 z-10 rounded-lg border border-white/80 bg-white/95 px-3 py-2 text-xs font-semibold text-[#29352f] shadow transition hover:bg-white"
              >
                View all {images.length} photos
              </button>
            </div>
          ) : (
            <div className="mt-7 flex h-64 items-center justify-center rounded-[24px] bg-[#f0eee8] text-sm text-[#758078]">
              Photos are being prepared for this stay.
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#edf5ef] px-3 py-1.5 text-xs font-semibold text-[#376247]">
                  <BadgeCheck size={14} />
                  Mehmaan Easy verified
                </span>
                {property.stayTier && (
                  <span className="rounded-full bg-[#f8eee8] px-3 py-1.5 text-xs font-semibold text-[#9b503e]">
                    {property.stayTier} collection
                  </span>
                )}
              </div>
              <h1 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-4xl">
                {property.title}
              </h1>
              <p className="mt-2 flex items-center gap-1.5 text-sm text-[#65716a]">
                <MapPin size={15} className="text-[#bd604a]" />
                {property.mapCoordinates ? "Exact map pin" : "Approximate location"} · {property.city}
              </p>
            </div>
            {property.rating && (
              <p className="flex items-center gap-1 text-sm font-semibold">
                <span aria-hidden="true">★</span> {Number(property.rating).toFixed(1)}
                {property.reviewsCount > 0 && (
                  <span className="font-normal text-[#65716a]">
                    ({property.reviewsCount} reviews)
                  </span>
                )}
              </p>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {images.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  onClick={() => setActiveImg(index)}
                  aria-label={`Select photo ${index + 1}`}
                  aria-pressed={activeImg === index}
                  className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${
                    activeImg === index ? "border-[#bd604a]" : "border-transparent"
                  }`}
                >
                  <img src={image} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {galleryOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${property.title} photos`}
              className="fixed inset-0 z-[70] flex flex-col bg-[#111713]/95 text-white backdrop-blur-sm"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-white/15 px-5 py-4 sm:px-8">
                <p className="text-sm font-semibold">
                  {property.title} <span className="font-normal text-white/65">· {images.length} photos</span>
                </p>
                <button
                  type="button"
                  onClick={() => setGalleryOpen(false)}
                  aria-label="Close photo gallery"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/25 transition hover:bg-white/10"
                >
                  <X size={19} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-8">
                <div className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-2">
                  {images.map((image, index) => (
                    <button
                      key={`${image}-${index}`}
                      type="button"
                      onClick={() => {
                        setActiveImg(index);
                        setGalleryOpen(false);
                      }}
                      aria-label={`Select photo ${index + 1}`}
                      className="overflow-hidden rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e1bd79]"
                    >
                      <img
                        src={image}
                        alt={`${property.title}, photo ${index + 1}`}
                        className="max-h-[70vh] w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="mt-9 grid gap-10 lg:grid-cols-[1fr_360px]">
            <div>
              <div className="border-b border-[#e8e7e1] pb-6">
                <h2 className="text-xl font-semibold text-[#29352f]">
                  {property.propertyType || "A welcoming stay"} in {property.city}
                </h2>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#65716a]">
                  <span className="inline-flex items-center gap-1.5">
                    <Users size={16} /> Sleeps {property.capacity || 2}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <BedDouble size={16} /> {property.bedrooms || 0} bedrooms
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Bath size={16} /> {property.bathrooms || 0} bathrooms
                  </span>
                  {Number(property.beds) > 0 && (
                    <span className="inline-flex items-center gap-1.5">
                      <BedDouble size={16} /> {property.beds} beds
                    </span>
                  )}
                  {property.propertyKind && <span>{property.propertyKind}</span>}
                </div>
              </div>

              <div className="border-b border-[#e8e7e1] py-7">
                <h2 className="text-lg font-semibold">About this stay</h2>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#65716a]">
                  {property.description}
                </p>
              </div>

              {property.amenities?.length > 0 && (
                <div className="border-b border-[#e8e7e1] py-7">
                  <h2 className="text-lg font-semibold">What this place offers</h2>
                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {property.amenities.map((amenity) => (
                      <span key={amenity} className="flex items-center gap-3 text-sm text-[#526058]">
                        <CheckCircle size={17} className="text-[#5b8a68]" />
                        {amenity}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="border-b border-[#e8e7e1] py-7">
                <h2 className="text-lg font-semibold">House rules & safety</h2>
                <div className="mt-4 grid gap-3 text-sm text-[#526058] sm:grid-cols-2">
                  <p><strong>Check-in:</strong> {property.checkInTime || "14:00"}</p>
                  <p><strong>Check-out:</strong> {property.checkOutTime || "11:00"}</p>
                  <p><strong>Quiet hours:</strong> {property.houseRules?.quietHours || "Not specified"}</p>
                  <p><strong>Smoking:</strong> {property.houseRules?.smoking ? "Allowed" : "Not allowed"}</p>
                  <p><strong>Pets:</strong> {property.houseRules?.pets || property.petFriendly ? "Allowed" : "Not allowed"}</p>
                  <p><strong>Parties:</strong> {property.houseRules?.parties ? "Allowed" : "Not allowed"}</p>
                  <p><strong>Children:</strong> {property.houseRules?.children === false ? "Not suitable" : "Welcome"}</p>
                  <p><strong>Outside guests:</strong> {property.houseRules?.outsideGuests ? "Allowed" : "Not allowed"}</p>
                </div>
                {property.houseRules?.additionalRules && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-[#65716a]">{property.houseRules.additionalRules}</p>}
                <h3 className="mt-5 text-sm font-semibold">Safety information</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {Object.entries(property.safetyRules || {})
                    .filter(([key, enabled]) => key !== "notes" && enabled === true)
                    .map(([key]) => (
                      <span key={key} className="rounded-full bg-[#edf5ef] px-3 py-1.5 text-xs text-[#376247]">
                        {key.replaceAll(/([A-Z])/g, " $1")}
                      </span>
                    ))}
                  {!Object.entries(property.safetyRules || {}).some(([key, enabled]) => key !== "notes" && enabled === true) && (
                    <span className="text-xs text-[#758078]">No safety equipment has been specified.</span>
                  )}
                </div>
                {property.safetyRules?.notes && <p className="mt-3 text-sm leading-6 text-[#65716a]">{property.safetyRules.notes}</p>}
                <h3 className="mt-5 text-sm font-semibold">Cancellation policy</h3>
                <p className="mt-2 text-sm leading-6 text-[#65716a]">
                  {{ flexible: "Flexible · full refund until 1 day before check-in.", moderate: "Moderate · full refund until 5 days before check-in.", strict: "Strict · partial refund for early cancellations.", "non-refundable": "Non-refundable after the booking is confirmed." }[property.cancellationPolicy || "flexible"]}
                </p>
              </div>

              <div className="py-7">
                <h2 className="text-lg font-semibold">Location</h2>
                <p className="mt-1 text-sm text-[#65716a]">
                  Exact property location in {property.city}
                </p>
                <div className="mt-4">
                  <PropertyMap properties={[property]} destination={property.city} />
                </div>
                <p className="mt-3 text-xs leading-5 text-[#65716a]">
                  The map shows the host-provided pin. The full street address remains private.
                </p>
              </div>
            </div>

            <aside className="h-fit rounded-[24px] border border-[#e8e7e1] bg-white p-6 shadow-[0_12px_35px_rgba(32,45,37,0.08)] lg:sticky lg:top-28">
              <p className="text-2xl font-semibold text-[#29352f]">
                ₹{Number(property.price).toLocaleString("en-IN")}
                <span className="ml-1 text-sm font-normal text-[#65716a]">
                  {priceBasis === "night"
                    ? "/ night"
                    : priceBasis === "month"
                      ? "/ month"
                      : "/ stay"}
                </span>
              </p>
              <p className="mt-2 text-xs text-[#758078]">
                A 70% deposit is paid to the admin by UPI and manually verified before host approval.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <label className="rounded-xl border border-[#dedfd8] p-3 text-[10px] font-semibold uppercase tracking-wide text-[#65716a]">
                  <span className="flex items-center gap-1"><CalendarDays size={13} /> Check in</span>
                  <input
                    type="date"
                    min={today}
                    value={checkIn}
                    onChange={(event) => setCheckIn(event.target.value)}
                    className="mt-2 w-full bg-transparent text-xs text-[#29352f] outline-none [color-scheme:light]"
                  />
                </label>
                <label className="rounded-xl border border-[#dedfd8] p-3 text-[10px] font-semibold uppercase tracking-wide text-[#65716a]">
                  <span className="flex items-center gap-1"><CalendarDays size={13} /> Check out</span>
                  <input
                    type="date"
                    min={checkIn || undefined}
                    value={checkOut}
                    onChange={(event) => setCheckOut(event.target.value)}
                    className="mt-2 w-full bg-transparent text-xs text-[#29352f] outline-none [color-scheme:light]"
                  />
                </label>
              </div>
              <label className="mt-2 block rounded-xl border border-[#dedfd8] p-3 text-[10px] font-semibold uppercase tracking-wide text-[#65716a]">
                Guests
                <select
                  value={guests}
                  onChange={(event) => setGuests(Number(event.target.value))}
                  className="mt-2 w-full bg-transparent text-xs text-[#29352f] outline-none"
                >
                  {Array.from({ length: Math.min(20, Math.max(1, Number(property.capacity) || 2)) }, (_, index) => index + 1).map((count) => (
                    <option key={count} value={count}>{count} {count === 1 ? "guest" : "guests"}</option>
                  ))}
                </select>
              </label>
              {canRequestBooking && !bookingResult && (
                <div
                  id="booking-guest-details"
                  className="mt-3 scroll-mt-24 rounded-xl border border-[#dedfd8] p-3"
                >
                  <label
                    htmlFor="booking-guest-phone"
                    className="block text-[10px] font-semibold uppercase tracking-wide text-[#65716a]"
                  >
                    Contact phone
                  </label>
                  <div className="mt-2 flex gap-2">
                    <select
                      aria-label="Country calling code"
                      value={phoneCountryCode}
                      onChange={(event) => setPhoneCountryCode(event.target.value)}
                      className="max-w-[48%] rounded-lg border border-[#dedfd8] bg-white px-2 py-2 text-xs text-[#29352f] outline-none focus:border-[#7d9c84]"
                    >
                      {PHONE_COUNTRY_CODES.map(({ country, code }) => (
                        <option key={`${country}-${code}`} value={code}>
                          {country} ({code})
                        </option>
                      ))}
                    </select>
                    <input
                      id="booking-guest-phone"
                      form="booking-request"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      required
                      minLength={6}
                      maxLength={15}
                      pattern="[0-9]{6,15}"
                      value={guestPhone}
                      onChange={(event) => setGuestPhone(event.target.value.replace(/\D/g, ""))}
                      aria-label="Contact phone number"
                      className="min-w-0 flex-1 rounded-lg border border-[#dedfd8] bg-white px-3 py-2 text-sm text-[#29352f] outline-none focus:border-[#7d9c84]"
                    />
                  </div>
                </div>
              )}
              {!tripDatesValid && (
                <p role="alert" className="mt-3 text-xs text-[#a1392d]">
                  Check-out must be after check-in.
                </p>
              )}
              {checkIn && checkIn < today && (
                <p role="alert" className="mt-3 text-xs text-[#a1392d]">
                  Check-in must be today or later.
                </p>
              )}
              {(checkIn && !checkOut) || (!checkIn && checkOut) ? (
                <p className="mt-3 text-xs text-[#8b5a18]">Choose both dates to request a stay.</p>
              ) : null}
              {nights > 0 && !meetsMinimumStay && (
                <p className="mt-3 text-xs text-[#a1392d]">
                  This stay requires at least {minimumNights} nights.
                </p>
              )}
              {nights > 0 && priceBasis === "night" && (
                <div
                  aria-label="Estimated price breakdown"
                  className="mt-4 space-y-2 rounded-2xl bg-[#f7f5f1] p-4 text-xs text-[#526058]"
                >
                  <div className="flex justify-between gap-3">
                    <span>
                      Accommodation · {nights} {nights === 1 ? "night" : "nights"}
                    </span>
                    <span>₹{accommodationTotal.toLocaleString("en-IN")}</span>
                  </div>
                  {extraGuestTotal > 0 && (
                    <div className="flex justify-between gap-3">
                      <span>Additional guest charges</span>
                      <span>₹{extraGuestTotal.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                  {discountTotal > 0 && (
                    <div className="flex justify-between gap-3 text-[#376247]">
                      <span>Stay discount ({discountPercent}%)</span>
                      <span>−₹{discountTotal.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                  {cleaningFee > 0 && (
                    <div className="flex justify-between gap-3">
                      <span>Cleaning fee</span>
                      <span>₹{cleaningFee.toLocaleString("en-IN")}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#e1dfd8] pt-2 font-semibold text-[#29352f]">
                    <span>Estimated subtotal</span>
                    <span>₹{estimatedTotal.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span>70% intended online payment</span>
                    <span>₹{(estimatedTotal * 0.7).toLocaleString("en-IN", {
                      maximumFractionDigits: 2,
                    })}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span>30% intended at check-in</span>
                    <span>₹{(estimatedTotal * 0.3).toLocaleString("en-IN", {
                      maximumFractionDigits: 2,
                    })}</span>
                  </div>
                  <p className="border-t border-[#e1dfd8] pt-2 leading-5 text-[#758078]">
                    Estimate only. The final deposit is calculated on the server when you submit. UPI is a manual transfer, not a payment gateway.
                  </p>
                </div>
              )}
              {nights > 0 && priceBasis !== "night" && (
                <p className="mt-3 rounded-xl bg-[#f7f5f1] p-3 text-xs leading-5 text-[#758078]">
                  This listing is priced per {priceBasis === "month" ? "month" : "stay"}.
                  A date-based quote is not available yet; ask support to confirm
                  the price and availability.
                </p>
              )}
              {canRequestBooking && !bookingResult && (
                <form id="booking-request" onSubmit={submitBookingRequest} className="mt-4 space-y-2">
                  {bookingError && (
                    <p role="alert" className="text-xs leading-5 text-[#a1392d]">{bookingError}</p>
                  )}
                  {user ? (
                    <button
                      type="submit"
                      disabled={requestingBooking || !datesAreFuture || !meetsMinimumStay}
                      className="w-full rounded-full bg-[#bd604a] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#a94d39] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {requestingBooking ? "Sending request…" : "Request to book"}
                    </button>
                  ) : (
                    <Link
                      href={`/login?next=${encodeURIComponent(`/property/${id}#booking-guest-details`)}`}
                      onClick={saveBookingDraft}
                      className="block w-full rounded-full bg-[#bd604a] px-5 py-3 text-center text-sm font-semibold text-white transition hover:bg-[#a94d39]"
                    >
                      Request this stay
                    </Link>
                  )}
                  <p className="text-center text-xs leading-5 text-[#758078]">
                    After requesting, pay the 70% deposit to the admin by UPI. The admin verifies it before the host can approve.
                  </p>
                </form>
              )}
              {bookingResult && (
                <motion.div
                  role="status"
                  aria-live="polite"
                  initial={{ opacity: 0, y: 16, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 22 }}
                  className="relative mt-4 overflow-hidden rounded-2xl border border-[#8bb79c]/40 bg-gradient-to-br from-[#173b36] via-[#19433b] to-[#215346] p-5 text-white shadow-[0_16px_36px_rgba(20,55,46,0.2)] sm:p-6"
                >
                  <motion.span
                    aria-hidden="true"
                    className="absolute right-5 top-5 text-[#b6dfc2]"
                    initial={{ scale: 0.3, rotate: -30 }}
                    animate={{ scale: [0.3, 1.18, 1], rotate: 0 }}
                    transition={{ duration: 0.65, ease: "easeOut" }}
                  >
                    <CheckCircle size={30} />
                  </motion.span>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#c2e1ca]">
                    Request saved
                  </p>
                  <h3 className="mt-2 pr-10 text-lg font-semibold leading-7 text-white">
                    Pay your deposit to continue
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-white/80">
                    Pay the 70% deposit, then enter your UPI transaction ID below. The host can confirm after admin verification.
                  </p>
                  {!bookingNotificationSent && (
                    <p className="mt-2 text-xs leading-5 text-[#ffe0b5]">
                      Email update unavailable. You can track this booking from your dashboard.
                    </p>
                  )}
                  <a
                    href={getUpiUrl(bookingResult)}
                    aria-label="Open an available UPI app to pay the deposit"
                    className="mt-4 flex min-h-16 w-full items-center justify-between gap-3 rounded-full bg-white px-4 py-2 text-left text-[#173b36] transition hover:bg-[#eaf3ec]"
                  >
                    <span className="flex items-center gap-3">
                      <span className="flex h-11 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#e8e7e1] bg-white p-1">
                        <img src="/upi%20logo.webp" alt="UPI" className="h-full w-full object-contain" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold">Pay with UPI</span>
                        <span className="mt-0.5 block text-xs text-[#526058]">
                          ₹{Number(bookingResult.online_intended).toLocaleString("en-IN")}
                        </span>
                      </span>
                    </span>
                    <span aria-hidden="true" className="pr-1 text-xl">›</span>
                  </a>
                  <Link
                    href="/dashboard"
                    className="mt-3 inline-flex min-h-10 items-center justify-center rounded-full border border-white/35 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
                  >
                    Track booking
                  </Link>
                </motion.div>
              )}
              {bookingResult && (
                <BookingPaymentCard
                  booking={bookingResult}
                  showUpiButton={false}
                  onUpdated={(updatedBooking) => setBookingResult(updatedBooking)}
                />
              )}
              {!canRequestBooking && (
                <p className="mt-4 text-xs leading-5 text-[#758078]">
                  Booking requests require a nightly rate. Chat with our team for a quote for this listing.
                </p>
              )}
              {chatError && <p role="alert" className="mt-3 text-xs text-[#8d392c]">{chatError}</p>}
              <button
                type="button"
                onClick={() => {
                  if (!openTawkChat()) setChatError("Live chat is still loading. Please try again in a moment.");
                }}
                className="mt-3 w-full rounded-full border border-[#d8d9d2] px-5 py-3 text-sm font-semibold text-[#34433b] transition hover:bg-[#f7f5f1]"
              >
                Chat with Mehmaan Easy
              </button>
              <div className="mt-5 flex items-start gap-2 border-t border-[#eeeeea] pt-4 text-xs leading-5 text-[#65716a]">
                <Heart size={15} className="mt-0.5 shrink-0 text-[#bd604a]" />
                A request does not reserve dates. The admin verifies the deposit first, then the host confirms availability.
              </div>
            </aside>
          </div>
          {similarError && (
            <p role="alert" className="mt-8 rounded-2xl bg-[#fff1ed] p-4 text-sm text-[#8d392c]">{similarError}</p>
          )}
          {!hasBookedProperty && !similarLoading && !similarError && similarProperties.length > 0 && (
            <section className="mt-12">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#bd604a]">Keep exploring</p>
                  <h2 className="mt-2 text-2xl font-semibold">Similar stays</h2>
                </div>
                <Link href="/properties" className="text-sm font-semibold text-[#526058] hover:text-[#bd604a]">See all stays</Link>
              </div>
              <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {similarProperties.map((item) => (
                  <Link key={item.id || item._id} href={`/property/${item.id || item._id}`} className="overflow-hidden rounded-2xl border border-[#e8e7e1] bg-white transition hover:-translate-y-1 hover:shadow-lg">
                    <img src={item.images?.[0] || "/logo.png"} alt={item.title} className="h-44 w-full object-cover" />
                    <div className="p-4">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-[#bd604a]">{item.stayTier || "Stay"}</p>
                      <h3 className="mt-1 font-semibold text-[#29352f]">{item.title}</h3>
                      <p className="mt-1 text-xs text-[#65716a]">{item.city} · {item.propertyType || "Stay"}</p>
                      <p className="mt-3 text-sm font-semibold text-[#34433b]">
                        ₹{Number(item.price).toLocaleString("en-IN")} <span className="font-normal text-[#65716a]">/ {item.priceBasis || "night"}</span>
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </motion.div>
      </section>
    </main>
  );
}
