"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/context/AuthContext";
import { parseMapCoordinates } from "@/lib/mapLocation";

const PropertyPinPicker = dynamic(() => import("@/components/PropertyPinPicker"), {
  ssr: false,
  loading: () => (
    <div className="h-64 animate-pulse rounded-2xl bg-ink-panel" aria-label="Loading location map" />
  ),
});

const PROPERTY_TYPES = [
  "Hotel",
  "Resort",
  "Villa",
  "Homestay",
  "Apartment",
  "Boutique Hotel",
  "Farmhouse",
  "Holiday Home",
  "Serviced Apartment",
];
const AMENITIES = [
  "Wi-Fi",
  "Air conditioning",
  "Swimming pool",
  "Free parking",
  "Breakfast included",
  "Beach access",
  "Kitchen",
  "Washer",
  "Workspace",
  "Pet friendly",
  "Lift",
  "Power backup",
  "Security",
];
const LISTING_STEPS = [
  { sectionId: "listing-details", title: "Overview", detail: "Start with the essentials guests need to know." },
  { sectionId: "listing-pricing", title: "Pricing", detail: "Set your rates and check-in details." },
  { sectionId: "listing-space", title: "Space", detail: "Describe the rooms, beds and amenities." },
  { sectionId: "listing-policies", title: "Policies", detail: "Choose house rules and safety details." },
  { sectionId: "listing-location", title: "Location", detail: "Add your address and place the map pin." },
  { sectionId: "listing-photos", title: "Photos", detail: "Show guests what makes your stay special." },
];

import { Suspense } from "react";

function HostEditorHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[#e8e7e1] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/dashboard" aria-label="Mehmaan Easy host dashboard" className="flex items-center gap-2.5">
          <img src="/logo-mark.png" alt="" className="h-9 w-9 rounded-xl object-cover" />
          <span className="text-sm font-semibold tracking-tight text-[#29352f]">
            mehmaan easy <span className="text-[#bd604a]">HOST</span>
          </span>
        </Link>
        <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-full border border-[#e8e7e1] px-3.5 py-2 text-xs font-semibold text-[#526058] transition hover:bg-[#f7f5f1]">
          <ArrowLeft size={14} /> Host dashboard
        </Link>
      </div>
    </header>
  );
}

function PostPropertyForm() {
  const { user, profile, profileError, loading: authLoading, fetchWithAuth, setRole, refreshProfile } = useAuth();
  const router = useRouter();
  const editId = useSearchParams().get("edit");

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "Rental",
    propertyType: "Homestay",
    stayTier: "Easy",
    priceBasis: "night",
    price: "",
    weekendPrice: "",
    cleaningFee: "",
    minimumNights: "1",
    beds: "1",
    sleepingRooms: [{ name: "Bedroom 1", beds: ["Queen bed"] }],
    propertyKind: "Entire place",
    checkInTime: "14:00",
    checkOutTime: "11:00",
    extraGuestPricing: { enabled: false, baseGuests: 1, extraGuestFee: 0 },
    discounts: { weekly: 0, monthly: 0, lastMinute: 0 },
    houseRules: {
      quietHours: "",
      smoking: false,
      pets: false,
      parties: false,
      children: true,
      outsideGuests: false,
      additionalRules: "",
    },
    safetyRules: {
      smokeAlarm: false,
      carbonMonoxideAlarm: false,
      fireExtinguisher: false,
      firstAidKit: false,
      securityCamera: false,
      poolSafety: false,
      notes: "",
    },
    cancellationPolicy: "flexible",
    area: "",
    bedrooms: "",
    bathrooms: "",
    capacity: "2",
    amenities: [],
    petFriendly: false,
    address: "",
    city: "",
    pincode: "",
    lat: "",
    lng: "",
    shareExactLocation: true,
    isFeatured: false,
  });
  const [mapLink, setMapLink] = useState("");
  const [files, setFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [existingImages, setExistingImages] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [hostReady, setHostReady] = useState(false);
  const [customAmenity, setCustomAmenity] = useState("");
  const roleSetupUser = useRef("");
  const formRef = useRef(null);
  const [activeStep, setActiveStep] = useState(0);

  useEffect(() => {
    const targetId = window.location.hash.slice(1);
    const stepIndex = LISTING_STEPS.findIndex((step) => step.sectionId === targetId);
    if (stepIndex >= 0) setActiveStep(stepIndex);
  }, []);

  useEffect(() => {
    const previews = files.map((file) => URL.createObjectURL(file));
    setFilePreviews(previews);
    return () => previews.forEach((preview) => URL.revokeObjectURL(preview));
  }, [files]);

  useEffect(() => {
    if (authLoading || !user || !profile) return;
    if (profile.role === "host" || profile.role === "admin") {
      setHostReady(true);
      return;
    }
    if (roleSetupUser.current === user.id) return;
    roleSetupUser.current = user.id;
    setRole("host")
      .then(() => {
        try {
          window.localStorage.setItem("mehmaan-easy:view-mode", "host");
        } catch (storageError) {
          console.error("Unable to save the host workspace preference:", storageError);
        }
        setHostReady(true);
      })
      .catch((roleError) => {
        setError(roleError.message || "Unable to set up host access.");
      });
  }, [authLoading, profile, setRole, user]);

  useEffect(() => {
    if (!editId || !user) return;
    (async () => {
      try {
        const res = await fetchWithAuth(`/api/properties/${editId}`);
        if (!res.ok) {
          throw new Error("Unable to load this listing for editing.");
        }
        const data = await res.json();
        const d = data.property;
        setForm((f) => ({
          ...f,
          ...d,
          propertyType: d.propertyType || "Apartment",
          stayTier: d.stayTier || "Easy",
          priceBasis: d.priceBasis || (d.category === "Rental" ? "month" : "listing"),
          price: String(d.price),
          weekendPrice: d.weekendPrice == null ? "" : String(d.weekendPrice),
          cleaningFee: d.cleaningFee == null ? "" : String(d.cleaningFee),
          minimumNights: String(d.minimumNights || 1),
          beds: String(d.beds || 0),
          sleepingRooms: Array.isArray(d.sleepingRooms) ? d.sleepingRooms : f.sleepingRooms,
          extraGuestPricing: d.extraGuestPricing || f.extraGuestPricing,
          discounts: d.discounts || f.discounts,
          houseRules: d.houseRules || f.houseRules,
          safetyRules: d.safetyRules || f.safetyRules,
          area: String(d.area || ""),
          capacity: String(d.capacity || 2),
          petFriendly: Boolean(d.petFriendly),
          lat: String(d.location?.coordinates?.[1] ?? d.lat ?? ""),
          lng: String(d.location?.coordinates?.[0] ?? d.lng ?? ""),
          shareExactLocation: true,
        }));
        setExistingImages(d.images || []);
      } catch (e) {
        setError(e.message || "Error loading listing for edit.");
      }
    })();
  }, [editId, fetchWithAuth, user]);

  function update(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function toggleAmenity(a) {
    setForm((f) => ({
      ...f,
      amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a],
    }));
  }

  function addCustomAmenity() {
    const amenity = customAmenity.trim();
    if (!amenity) return;

    const existingAmenity = [...AMENITIES, ...form.amenities].find(
      (item) => item.toLowerCase() === amenity.toLowerCase()
    );
    if (existingAmenity) {
      if (!form.amenities.includes(existingAmenity)) {
        update("amenities", [...form.amenities, existingAmenity]);
      }
    } else {
      update("amenities", [...form.amenities, amenity]);
    }
    setCustomAmenity("");
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      setError("Location detection is not available in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        update("lat", String(pos.coords.latitude));
        update("lng", String(pos.coords.longitude));
        setError("");
      },
      () => setError("Location access was unavailable. Place the pin on the map or paste a Google Maps link."),
      { enableHighAccuracy: false, timeout: 10000 }
    );
  }

  function applyMapLink() {
    const coordinates = parseMapCoordinates(mapLink);
    if (!coordinates) {
      setError("We couldn’t find coordinates in that link. Use a full Google Maps URL with a pin, or paste latitude, longitude.");
      return;
    }
    update("lat", String(coordinates.lat));
    update("lng", String(coordinates.lng));
    setError("");
  }

  function nextStep() {
    setError("");
    const currentStep = formRef.current?.querySelector(`[data-listing-step="${activeStep}"]`);
    const invalidField = currentStep?.querySelector(":invalid");
    if (invalidField) {
      invalidField.reportValidity();
      return;
    }
    if (activeStep === 4 && (!form.lat || !form.lng)) {
      setError("Place a pin on the map before continuing.");
      return;
    }
    setActiveStep((step) => Math.min(step + 1, LISTING_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (activeStep < LISTING_STEPS.length - 1) {
      nextStep();
      return;
    }
    setError("");
    if (!user || !profile || !hostReady) {
      setError("Sign in to your host account before posting a property.");
      return;
    }
    if (!form.lat || !form.lng) {
      setError("Place a pin on the map before submitting. It will appear on the public stay map.");
      return;
    }
    if (existingImages.length + files.length < 3) {
      setError("Add at least three property photos before submitting for review.");
      return;
    }
    setSubmitting(true);
    try {
      const uploaded = [];
      const uploadedPaths = [];
      for (const file of files) {
        if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) || file.size > 10 * 1024 * 1024) {
          throw new Error("Use JPG, PNG, WebP, or AVIF photos up to 10 MB each.");
        }
        const fileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `${user.id}/${crypto.randomUUID()}-${fileName}`;
        const { error: uploadError } = await supabase.storage
          .from("property-images")
          .upload(path, file, { cacheControl: "3600", upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(path);
        uploaded.push(supabase.storage.from("property-images").getPublicUrl(path).data.publicUrl);
      }
      const images = [...existingImages, ...uploaded];

      const payload = {
        ...form,
        category: "Rental",
        priceBasis: form.priceBasis,
        price: Number(form.price),
        area: Number(form.area) || 0,
        bedrooms: Number(form.bedrooms) || 0,
        bathrooms: Number(form.bathrooms) || 0,
        capacity: Number(form.capacity) || 1,
        weekendPrice: form.weekendPrice ? Number(form.weekendPrice) : null,
        cleaningFee: Number(form.cleaningFee) || 0,
        minimumNights: Number(form.minimumNights) || 1,
        beds: Number(form.beds) || 0,
        lat: form.lat ? Number(form.lat) : null,
        lng: form.lng ? Number(form.lng) : null,
        images,
      };

      const url = editId ? `/api/properties/${editId}` : "/api/properties";
      const method = editId ? "PUT" : "POST";

      const res = await fetchWithAuth(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        if (data.setupRequired && uploadedPaths.length) {
          const { error: cleanupError } = await supabase.storage
            .from("property-images")
            .remove(uploadedPaths);
          if (cleanupError) {
            console.error("Unable to clean up listing photos after a setup error:", cleanupError);
            throw new Error(`${data.error || "Listing setup is incomplete."} Some uploaded photos could not be removed.`);
          }
        }
        throw new Error(data.error || "Failed to save listing.");
      }

      router.push("/dashboard");
    } catch (err) {
      setError(err.message || "Failed to save listing.");
    } finally {
      setSubmitting(false);
    }
  }


  if (authLoading) {
    return (
      <main data-host-panel className="min-h-screen bg-[#fffdf9] text-[#29352f]">
        <HostEditorHeader />
        <p className="mx-auto max-w-lg px-5 py-40 text-center text-sm text-[#758078]">
          Checking your account…
        </p>
      </main>
    );
  }

  if (!user) {
    const next = `/post${editId ? `?edit=${encodeURIComponent(editId)}` : ""}`;
    return (
      <main data-host-panel className="min-h-screen bg-[#fffdf9] text-[#29352f]">
        <HostEditorHeader />
        <section className="mx-auto max-w-lg px-5 py-28 text-center">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#bd604a]">Become a host</p>
          <h1 className="font-display text-3xl font-semibold text-[#29352f]">Sign in before you start</h1>
          <p className="mt-3 text-sm leading-6 text-[#758078]">
            Sign in or create an account first. We’ll bring you straight back here to list your stay.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href={`/login?next=${encodeURIComponent(next)}`}
              className="rounded-full bg-[#20372f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#2d4a40]"
            >
              Log in
            </Link>
            <Link
              href={`/register?next=${encodeURIComponent(next)}`}
              className="rounded-full border border-[#e8e7e1] px-6 py-3 text-sm font-semibold text-[#34433b] transition hover:bg-[#f7f5f1]"
            >
              Create account
            </Link>
          </div>
        </section>
      </main>
    );
  }

  if (!profile || !hostReady) {
    return (
      <main data-host-panel className="min-h-screen bg-[#fffdf9] text-[#29352f]">
        <HostEditorHeader />
        <section className="mx-auto max-w-lg px-5 py-28 text-center text-sm text-[#758078]">
          <p>{error || profileError || "Setting up your host account…"}</p>
          {profileError && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await refreshProfile();
                } catch (refreshError) {
                  setError(refreshError.message || "Unable to load your account profile.");
                }
              }}
              className="mt-4 rounded-full border border-[#e8e7e1] px-4 py-2 text-[#34433b] transition hover:bg-[#f7f5f1]"
            >
              Retry
            </button>
          )}
        </section>
      </main>
    );
  }

  return (
    <main data-host-panel className="min-h-screen bg-[#fffdf9] text-[#29352f]">
      <HostEditorHeader />
      <section className="mx-auto max-w-5xl px-5 pb-12 pt-8 sm:px-8">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <div className="mb-6">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-[#bd604a]">
                {editId ? "EDIT YOUR STAY" : "HOST WORKSPACE"}
              </p>
              <h1 className="font-display text-3xl font-semibold text-[#29352f] sm:text-4xl">
                {editId ? "Manage your listing" : "List your stay"}
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[#758078]">
                Add your details one step at a time. Your listing goes live after review.
              </p>
            </div>
          </div>

          <div className="mb-5 rounded-2xl border border-[#e8e7e1] bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <p className="font-semibold text-[#29352f]">Step {activeStep + 1} of {LISTING_STEPS.length} · {LISTING_STEPS[activeStep].title}</p>
              <p className="text-[#758078]">{Math.round(((activeStep + 1) / LISTING_STEPS.length) * 100)}% complete</p>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[#f0eee8]">
              <div className="h-full rounded-full bg-[#20372f] transition-[width] duration-300" style={{ width: `${((activeStep + 1) / LISTING_STEPS.length) * 100}%` }} />
            </div>
            <ol aria-label="Listing progress" className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
              {LISTING_STEPS.map((step, index) => (
                <li key={step.title} aria-current={index === activeStep ? "step" : undefined} className="flex items-center gap-2">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    index < activeStep ? "bg-[#edf5ef] text-[#376247]" : index === activeStep ? "bg-[#20372f] text-white" : "bg-[#f7f5f1] text-[#758078]"
                  }`}>
                    {index < activeStep ? <Check size={13} /> : index + 1}
                  </span>
                  <span className={`truncate text-[11px] ${index === activeStep ? "font-semibold text-[#29352f]" : "text-[#758078]"}`}>{step.title}</span>
                </li>
              ))}
            </ol>
          </div>

          <form ref={formRef} noValidate onSubmit={handleSubmit} className="min-w-0">
            <section id="listing-details" data-listing-step="0" hidden={activeStep !== 0} className="space-y-4 rounded-3xl border border-[#e8e7e1] bg-white p-5 shadow-[0_5px_20px_rgba(27,39,32,0.04)] sm:p-7">
              <div className="mb-4">
                <h2 className="text-lg font-semibold text-[#29352f]">Tell guests about your stay</h2>
                <p className="mt-1 text-sm leading-5 text-[#758078]">A clear title and description help guests decide if your stay is right for them.</p>
              </div>
            <Field label="Title">
              <input
                required
                value={form.title}
                onChange={(e) => update("title", e.target.value)}
                className="input"
              />
            </Field>
            <Field label="Description">
              <textarea
                required
                rows={4}
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
                className="input resize-none"
              />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Area shown to guests">
                <input value={form.areaLabel || form.city} onChange={(event) => update("areaLabel", event.target.value)} className="input" placeholder="Example: Baga, Goa" />
              </Field>
              <Field label="Type of stay">
                <select value={form.propertyType} onChange={(e) => update("propertyType", e.target.value)} className="input">
                  {PROPERTY_TYPES.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </Field>
              <div className="rounded-xl border border-[#e8e7e1] bg-[#f7f5f1] p-3">
                <p className="text-xs font-semibold text-[#29352f]">Stay collection</p>
                <p className="mt-1 text-xs leading-5 text-[#758078]">
                  Mehmaan Easy assigns Classic, Easy, or Royal during the approval review.
                </p>
              </div>
            </div>
            </section>

            <section data-listing-step="1" hidden={activeStep !== 1} className="rounded-3xl border border-[#e8e7e1] bg-white p-5 shadow-[0_5px_20px_rgba(27,39,32,0.04)] sm:p-7">
              <div className="mb-5">
                <h2 className="text-lg font-semibold text-[#29352f]">Set your price</h2>
                <p className="mt-1 text-sm text-[#758078]">You can adjust your rates whenever you need.</p>
              </div>
            <div id="listing-pricing" className="scroll-mt-28 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Price (₹)">
                <input
                  required
                  min="1"
                  type="number"
                  value={form.price}
                  onChange={(e) => update("price", e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Price is per">
                <select value={form.priceBasis} onChange={(e) => update("priceBasis", e.target.value)} className="input">
                  <option value="night">Night</option>
                  <option value="month">Month</option>
                </select>
              </Field>
            </div>

            <div className="mt-5 space-y-4 border-t border-[#eeeeea] pt-5">
              <h3 className="text-sm font-semibold text-[#29352f]">Availability and extra charges</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field label="Weekend rate (₹)">
                  <input min="1" type="number" value={form.weekendPrice} onChange={(event) => update("weekendPrice", event.target.value)} className="input" placeholder="Optional" />
                </Field>
                <Field label="Cleaning fee (₹)">
                  <input min="0" type="number" value={form.cleaningFee} onChange={(event) => update("cleaningFee", event.target.value)} className="input" />
                </Field>
                <Field label="Minimum nights">
                  <input min="1" max="90" type="number" value={form.minimumNights} onChange={(event) => update("minimumNights", event.target.value)} className="input" />
                </Field>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Check-in time">
                  <input type="time" value={form.checkInTime} onChange={(event) => update("checkInTime", event.target.value)} className="input" />
                </Field>
                <Field label="Check-out time">
                  <input type="time" value={form.checkOutTime} onChange={(event) => update("checkOutTime", event.target.value)} className="input" />
                </Field>
              </div>
              <label className="mt-4 flex items-center gap-2 text-sm text-cream/75">
                <input
                  type="checkbox"
                  checked={Boolean(form.extraGuestPricing.enabled)}
                  onChange={(event) => update("extraGuestPricing", { ...form.extraGuestPricing, enabled: event.target.checked })}
                />
                Charge extra for additional guests
              </label>
              {form.extraGuestPricing.enabled && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Included guests">
                    <input type="number" min="1" value={form.extraGuestPricing.baseGuests} onChange={(event) => update("extraGuestPricing", { ...form.extraGuestPricing, baseGuests: Number(event.target.value) })} className="input" />
                  </Field>
                  <Field label="Extra guest fee (₹ / night)">
                    <input type="number" min="0" value={form.extraGuestPricing.extraGuestFee} onChange={(event) => update("extraGuestPricing", { ...form.extraGuestPricing, extraGuestFee: Number(event.target.value) })} className="input" />
                  </Field>
                </div>
              )}
            </div>
            </section>

            <section data-listing-step="2" hidden={activeStep !== 2} className="space-y-5 rounded-3xl border border-[#e8e7e1] bg-white p-5 shadow-[0_5px_20px_rgba(27,39,32,0.04)] sm:p-7">
              <div>
                <h2 className="text-lg font-semibold text-[#29352f]">Tell guests about your space</h2>
                <p className="mt-1 text-sm text-[#758078]">Add a few details so guests know what to expect.</p>
              </div>
            <div id="listing-space" className="scroll-mt-28 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Field label="Sleeps up to">
                <input
                  required
                  min="1"
                  type="number"
                  value={form.capacity}
                  onChange={(e) => update("capacity", e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Bedrooms">
                <input
                  min="0"
                  type="number"
                  value={form.bedrooms}
                  onChange={(e) => update("bedrooms", e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Bathrooms">
                <input
                  min="0"
                  type="number"
                  value={form.bathrooms}
                  onChange={(e) => update("bathrooms", e.target.value)}
                  className="input"
                />
              </Field>
              <Field label="Area (sqft, optional)">
                <input
                  type="number"
                  value={form.area}
                  onChange={(e) => update("area", e.target.value)}
                  className="input"
                />
              </Field>
            </div>

            <div className="space-y-4 border-t border-[#eeeeea] pt-5">
              <h3 className="text-sm font-semibold text-[#29352f]">Bedrooms and beds</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field label="Total beds">
                  <input min="0" type="number" value={form.beds} onChange={(event) => update("beds", event.target.value)} className="input" />
                </Field>
                <Field label="Guest access">
                  <select value={form.propertyKind} onChange={(event) => update("propertyKind", event.target.value)} className="input">
                    {["Entire place", "Private room", "Shared room"].map((kind) => <option key={kind}>{kind}</option>)}
                  </select>
                </Field>
              </div>
              <div className="mt-4">
                <p className="text-xs text-cream/60">Where guests sleep</p>
                <div className="mt-2 grid gap-2">
                  {form.sleepingRooms.map((room, index) => (
                    <div key={index} className="grid gap-2 rounded-xl border border-ink-line p-3 sm:grid-cols-[1fr_auto]">
                      <input
                        value={room.name}
                        onChange={(event) => update("sleepingRooms", form.sleepingRooms.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))}
                        className="input"
                      />
                      <button type="button" onClick={() => update("sleepingRooms", form.sleepingRooms.filter((_, itemIndex) => itemIndex !== index))} className="rounded-full border border-ink-line px-3 text-xs text-cream/70">Remove</button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={() => update("sleepingRooms", [...form.sleepingRooms, { name: `Bedroom ${form.sleepingRooms.length + 1}`, beds: ["Queen bed"] }])} className="mt-3 rounded-full border border-ink-line px-4 py-2 text-xs font-semibold text-cream/75">+ Add a room</button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-cream/60">Amenities</span>
              <div className="flex flex-wrap gap-2">
                {[...AMENITIES, ...form.amenities.filter((amenity) => !AMENITIES.some((item) => item.toLowerCase() === amenity.toLowerCase()))].map((a) => (
                  <button
                    type="button"
                    key={a}
                    onClick={() => toggleAmenity(a)}
                    aria-pressed={form.amenities.includes(a)}
                    className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                      form.amenities.includes(a)
                        ? "bg-gold text-ink border-gold"
                        : "border-ink-line text-cream/60 hover:border-gold"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={customAmenity}
                  onChange={(event) => setCustomAmenity(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addCustomAmenity();
                    }
                  }}
                  placeholder="Add another amenity"
                  aria-label="Add another amenity"
                  className="input min-w-0 flex-1"
                />
                <button
                  type="button"
                  onClick={addCustomAmenity}
                  disabled={!customAmenity.trim()}
                  className="rounded-full border border-ink-line px-4 py-2 text-xs font-semibold text-cream/75 transition hover:border-gold disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Add amenity
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-cream/70">
              <input
                type="checkbox"
                checked={form.petFriendly}
                onChange={(e) => update("petFriendly", e.target.checked)}
              />
              Pets are welcome
            </label>
            </section>

            <section data-listing-step="3" hidden={activeStep !== 3} className="space-y-5 rounded-3xl border border-[#e8e7e1] bg-white p-5 shadow-[0_5px_20px_rgba(27,39,32,0.04)] sm:p-7">
              <div>
                <h2 className="text-lg font-semibold text-[#29352f]">Set your house rules</h2>
                <p className="mt-1 text-sm text-[#758078]">Clear expectations help guests plan a comfortable stay.</p>
              </div>
            <section id="listing-policies" className="scroll-mt-28 space-y-4 border-b border-[#eeeeea] pb-5">
              <h3 className="text-sm font-semibold text-[#29352f]">Discounts and cancellation</h3>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  ["weekly", "Weekly discount (%)"],
                  ["monthly", "Monthly discount (%)"],
                  ["lastMinute", "Last-minute discount (%)"],
                ].map(([key, label]) => (
                  <Field key={key} label={label}>
                    <input min="0" max="100" type="number" value={form.discounts[key] || 0} onChange={(event) => update("discounts", { ...form.discounts, [key]: Number(event.target.value) })} className="input" />
                  </Field>
                ))}
              </div>
              <Field label="Cancellation policy">
                <select value={form.cancellationPolicy} onChange={(event) => update("cancellationPolicy", event.target.value)} className="input mt-1.5">
                  <option value="flexible">Flexible · full refund before check-in</option>
                  <option value="moderate">Moderate · partial refund</option>
                  <option value="strict">Strict · limited refund</option>
                  <option value="non-refundable">Non-refundable</option>
                </select>
              </Field>
            </section>

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-[#29352f]">House rules and safety</h3>
              <div className="mt-4 flex flex-wrap gap-2">
                {[
                  ["smoking", "No smoking"],
                  ["pets", "Pets allowed"],
                  ["parties", "No parties"],
                  ["children", "Children allowed"],
                  ["outsideGuests", "No outside guests"],
                ].map(([key, label]) => (
                  <label key={key} className="rounded-full border border-ink-line px-3 py-2 text-xs text-cream/75">
                    <input type="checkbox" checked={Boolean(form.houseRules[key])} onChange={(event) => update("houseRules", { ...form.houseRules, [key]: event.target.checked })} className="mr-2" />
                    {label}
                  </label>
                ))}
              </div>
              <Field label="Quiet hours / additional rules">
                <textarea rows={3} value={form.houseRules.additionalRules} onChange={(event) => update("houseRules", { ...form.houseRules, additionalRules: event.target.value })} className="input mt-1.5 resize-none" />
              </Field>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-cream/75 sm:grid-cols-3">
                {[
                  ["smokeAlarm", "Smoke alarm"],
                  ["carbonMonoxideAlarm", "Carbon monoxide alarm"],
                  ["fireExtinguisher", "Fire extinguisher"],
                  ["firstAidKit", "First aid kit"],
                  ["securityCamera", "Security camera"],
                  ["poolSafety", "Pool safety"],
                ].map(([key, label]) => (
                  <label key={key} className="rounded-xl border border-ink-line px-3 py-2">
                    <input type="checkbox" checked={Boolean(form.safetyRules[key])} onChange={(event) => update("safetyRules", { ...form.safetyRules, [key]: event.target.checked })} className="mr-2" />
                    {label}
                  </label>
                ))}
              </div>
            </section>
            </section>

            <section data-listing-step="4" hidden={activeStep !== 4} className="space-y-5 rounded-3xl border border-[#e8e7e1] bg-white p-5 shadow-[0_5px_20px_rgba(27,39,32,0.04)] sm:p-7">
              <div>
                <h2 className="text-lg font-semibold text-[#29352f]">Where can guests find your stay?</h2>
                <p className="mt-1 text-sm text-[#758078]">Your full address stays private. Guests see the area and map pin.</p>
              </div>
            <div id="listing-location" className="scroll-mt-28 grid gap-4">
            <Field label="Address">
              <input
                required
                value={form.address}
                onChange={(e) => update("address", e.target.value)}
                className="input"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="City">
                <input required value={form.city} onChange={(e) => update("city", e.target.value)} className="input" />
              </Field>
              <Field label="State">
                <input value={form.state || "Goa"} onChange={(event) => update("state", event.target.value)} className="input" />
              </Field>
              <Field label="Pincode">
                <input
                  required
                  value={form.pincode}
                  onChange={(e) => update("pincode", e.target.value)}
                  className="input"
                />
              </Field>
            </div>
            <Field label="Tourism license ID (optional · private)">
              <input
                value={form.tourismLicenseId || ""}
                onChange={(event) => update("tourismLicenseId", event.target.value)}
                maxLength={200}
                className="input"
              />
              <span className="mt-1 block text-xs text-cream/45">
                Only Mehmaan Easy admins can view this. You can leave it blank and share it later.
              </span>
            </Field>
            <section className="rounded-2xl border border-[#e8e7e1] bg-[#f7f5f1] p-4 sm:p-5">
              <div>
                <h2 className="text-sm font-semibold text-cream">Pin your stay on the public map</h2>
                <p className="mt-1 text-xs leading-5 text-cream/55">
                  Place the exact property pin by clicking the map, using your current location,
                  or pasting a Google Maps link. A map pin is required to publish your stay.
                </p>
              </div>
              <div className="mt-4">
                {activeStep === 4 && (
                  <PropertyPinPicker
                    latitude={form.lat}
                    longitude={form.lng}
                    onPick={(latitude, longitude) => {
                      update("lat", String(latitude));
                      update("lng", String(longitude));
                      setError("");
                    }}
                  />
                )}
              </div>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                <input
                  value={mapLink}
                  onChange={(event) => setMapLink(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      applyMapLink();
                    }
                  }}
                  aria-label="Google Maps link or coordinates"
                  placeholder="Paste a Google Maps link or 15.2993, 74.1240"
                  className="input"
                />
                <button
                  type="button"
                  onClick={applyMapLink}
                  className="shrink-0 rounded-full border border-ink-line px-4 py-2 text-xs font-semibold text-cream/80 transition-colors hover:border-gold hover:text-gold"
                >
                  Use this pin
                </button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={detectLocation}
                  className="rounded-full bg-white/10 px-4 py-2 text-xs font-semibold text-cream/85 transition-colors hover:bg-white/15"
                >
                  Use my current location
                </button>
                {form.lat && form.lng && (
                  <span className="text-xs text-cream/55">
                    Pin set · {Number(form.lat).toFixed(5)}, {Number(form.lng).toFixed(5)}
                  </span>
                )}
              </div>
              <p className="mt-4 border-t border-white/10 pt-4 text-xs leading-5 text-cream/70">
                <span className="font-semibold text-cream">Public map pin required.</span>{" "}
                The pin appears on your public listing and the stay map. Your full street
                address remains private.
              </p>
            </section>
            </div>
            </section>

            <section data-listing-step="5" hidden={activeStep !== 5} className="space-y-5 rounded-3xl border border-[#e8e7e1] bg-white p-5 shadow-[0_5px_20px_rgba(27,39,32,0.04)] sm:p-7">
              <div>
                <h2 className="text-lg font-semibold text-[#29352f]">Add photos of your stay</h2>
                <p className="mt-1 text-sm text-[#758078]">Choose at least three clear photos. You can add or remove photos later.</p>
              </div>
            <div id="listing-photos" className="scroll-mt-28 flex flex-col gap-2 text-sm text-[#526058]">
              <label htmlFor="property-images" className="text-sm font-semibold text-[#29352f]">Property photos</label>
              <input
                id="property-images"
                type="file"
                multiple
                accept="image/*"
                onChange={(event) => {
                  const selected = Array.from(event.target.files || []);
                  event.target.value = "";
                  const invalid = selected.find(
                    (file) =>
                      !["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) ||
                      file.size > 10 * 1024 * 1024
                  );
                  const available = Math.max(0, 30 - existingImages.length - files.length);
                  const additions = selected
                    .filter(
                      (file) =>
                        ["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type) &&
                        file.size <= 10 * 1024 * 1024
                    )
                    .slice(0, available);
                  setFiles((current) => [...current, ...additions]);
                  if (invalid) {
                    setError("Photos must be JPG, PNG, WebP, or AVIF files up to 10 MB each.");
                  } else if (selected.length > available) {
                    setError("A listing can have up to 30 photos.");
                  } else if (additions.length) {
                    setError("");
                  }
                }}
                className="input file:mr-3 file:rounded-full file:border-0 file:bg-[#f0eee8] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#34433b]"
              />
              <span className="text-xs text-[#758078]">
                {existingImages.length + files.length} selected. Add photos in multiple rounds; at least three are required.
              </span>
              {existingImages.length + files.length < 3 && (
                <span className="text-xs font-medium text-[#bd604a]">Select at least 3 photos to continue.</span>
              )}
              {(existingImages.length > 0 || files.length > 0) && (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {existingImages.map((img, i) => (
                    <div key={`${img}-${i}`} className="relative overflow-hidden rounded-lg">
                      <img src={img} className="h-24 w-full object-cover" alt={`Property photo ${i + 1}`} />
                      <button
                        type="button"
                        onClick={() => setExistingImages((images) => images.filter((_, index) => index !== i))}
                        className="absolute right-1 top-1 rounded-full bg-black/75 px-2 py-1 text-[10px] text-white"
                        aria-label={`Remove property photo ${i + 1}`}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  {files.map((file, i) => (
                    <div key={`${file.name}-${file.lastModified}-${i}`} className="relative overflow-hidden rounded-lg bg-[#f0eee8]">
                      <img src={filePreviews[i]} className="h-24 w-full object-cover" alt={file.name} />
                      <button
                        type="button"
                        onClick={() => setFiles((selected) => selected.filter((_, index) => index !== i))}
                        className="absolute right-1 top-1 rounded-full bg-black/75 px-2 py-1 text-[10px] text-white"
                        aria-label={`Remove ${file.name}`}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            </section>

            {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#8d392c]">{error}</p>}

            <div className="mt-5 flex items-center justify-between gap-3">
              {activeStep > 0 ? (
                <button type="button" onClick={() => { setError(""); setActiveStep((step) => Math.max(step - 1, 0)); window.scrollTo({ top: 0, behavior: "smooth" }); }} className="inline-flex items-center gap-2 rounded-full border border-[#e8e7e1] px-5 py-3 text-sm font-semibold text-[#526058] transition hover:bg-[#f7f5f1]">
                  <ArrowLeft size={16} /> Back
                </button>
              ) : <span />}
              {activeStep < LISTING_STEPS.length - 1 ? (
                <button type="button" onClick={nextStep} className="inline-flex items-center gap-2 rounded-full bg-[#20372f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#2d4a40]">
                  Continue to {LISTING_STEPS[activeStep + 1].title} <ArrowRight size={16} />
                </button>
              ) : (
                <button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-full bg-[#20372f] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#2d4a40] disabled:cursor-wait disabled:opacity-60">
                  {submitting ? "Submitting…" : editId ? "Submit changes for review" : "Submit for review"} <ArrowRight size={16} />
                </button>
              )}
            </div>
          </form>
        </motion.div>
      </section>

      <style jsx global>{`
        .input {
          background: #fff;
          border: 1px solid #e8e7e1;
          border-radius: 12px;
          padding: 12px;
          font-size: 14px;
          color: #29352f;
          outline: none;
          width: 100%;
        }
        .input:focus {
          border-color: #9b804b;
          box-shadow: 0 0 0 3px rgba(155, 128, 75, 0.12);
        }
      `}</style>
    </main>
  );
}

function Field({ label, children }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs text-[#526058]">
      {label}
      {children}
    </label>
  );
}

export default function PostPropertyPage() {
  return (
    <Suspense fallback={
      <main data-host-panel className="min-h-screen">
        <HostEditorHeader />
        <p className="py-24 text-center text-sm text-[#758078]">Loading editor…</p>
      </main>
    }>
      <PostPropertyForm />
    </Suspense>
  );
}
