"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Clock3,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import Navbar from "@/components/Navbar";
import BookingPanel from "@/components/BookingPanel";
import AdminPayoutManager from "@/components/AdminPayoutManager";
import AdminExperienceManager from "@/components/AdminExperienceManager";
import AdminSiteMediaManager from "@/components/AdminSiteMediaManager";
import { useAuth } from "@/context/AuthContext";

export default function AdminPage() {
  const { user, loading: authLoading, fetchWithAuth } = useAuth();
  const [properties, setProperties] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [marketplaceListings, setMarketplaceListings] = useState([]);
  const [calendarData, setCalendarData] = useState(null);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("properties");
  const [notes, setNotes] = useState({});
  const [tiers, setTiers] = useState({});
  const [policyQuery, setPolicyQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [marketplaceLoading, setMarketplaceLoading] = useState(false);
  const [marketplaceLoaded, setMarketplaceLoaded] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadQueues = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const [propertyResponse, enquiryResponse] = await Promise.all([
        fetchWithAuth("/api/admin/properties"),
        fetchWithAuth("/api/admin/enquiries"),
      ]);
      const [propertyData, enquiryData] = await Promise.all([
        propertyResponse.json(),
        enquiryResponse.json(),
      ]);
      if (!propertyResponse.ok) {
        throw new Error(propertyData.error || "Unable to load property reviews.");
      }
      if (!enquiryResponse.ok) {
        throw new Error(enquiryData.error || "Unable to load guest questions.");
      }
      setProperties(propertyData.properties || []);
      setEnquiries(enquiryData.enquiries || []);
    } catch (loadError) {
      setError(loadError.message || "Unable to load admin queues.");
    } finally {
      setLoading(false);
    }
  }, [fetchWithAuth, user]);

  async function loadMarketplaceListings() {
    if (!user) return;
    setMarketplaceLoading(true);
    setError("");
    try {
      const response = await fetchWithAuth("/api/admin/properties?scope=marketplace");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load marketplace listings.");
      setMarketplaceListings(data.properties || []);
      setMarketplaceLoaded(true);
    } catch (loadError) {
      setError(loadError.message || "Unable to load marketplace listings.");
    } finally {
      setMarketplaceLoading(false);
    }
  }

  async function loadCalendar() {
    if (!user) return;
    setCalendarLoading(true);
    setError("");
    try {
      const response = await fetchWithAuth("/api/admin/calendar");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load calendar management.");
      setCalendarData(data);
    } catch (loadError) {
      setError(loadError.message || "Unable to load calendar management.");
    } finally {
      setCalendarLoading(false);
    }
  }

  function selectTab(tab) {
    setActiveTab(tab);
    if (
      ["manage", "policies"].includes(tab) &&
      !marketplaceLoaded &&
      !marketplaceLoading
    ) {
      loadMarketplaceListings();
    }
    if (tab === "calendar" && !calendarData && !calendarLoading) loadCalendar();
  }

  useEffect(() => {
    if (authLoading) return;
    if (user) loadQueues();
    else setLoading(false);
  }, [authLoading, user, loadQueues]);

  async function reviewProperty(property, action) {
    const reviewNotes = (notes[property._id] || "").trim();
    if (action === "reject" && !reviewNotes) {
      setError("Add actionable improvement notes before rejecting a stay.");
      return;
    }
    setBusyId(property._id);
    setError("");
    setMessage("");
    try {
      const response = await fetchWithAuth(`/api/admin/properties/${property._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          notes: reviewNotes,
          stayTier: tiers[property._id] || property.stayTier || "Easy",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to review stay.");
      setProperties((items) => items.filter((item) => item._id !== property._id));
      setMessage(
        action === "approve"
          ? "Stay approved and published."
          : "Stay rejected; improvement notes were saved."
      );
    } catch (reviewError) {
      setError(reviewError.message || "Unable to review stay.");
    } finally {
      setBusyId("");
    }
  }

  async function markEnquiryReviewed(enquiry) {
    setBusyId(enquiry._id);
    setError("");
    setMessage("");
    try {
      const response = await fetchWithAuth("/api/admin/enquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enquiryId: enquiry._id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update enquiry.");
      setEnquiries((items) => items.filter((item) => item._id !== enquiry._id));
      setMessage("Guest question marked as reviewed.");
    } catch (reviewError) {
      setError(reviewError.message || "Unable to update enquiry.");
    } finally {
      setBusyId("");
    }
  }

  async function removeMarketplaceListing(property) {
    if (!window.confirm(`Remove “${property.title}” from public search? Existing booking records will be preserved.`)) {
      return;
    }
    setBusyId(property._id);
    setError("");
    setMessage("");
    try {
      const response = await fetchWithAuth(`/api/admin/properties/${property._id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to remove this listing.");
      setMarketplaceListings((items) => items.filter((item) => item._id !== property._id));
      setMessage("Listing removed from public search. Existing bookings were preserved.");
    } catch (removeError) {
      setError(removeError.message || "Unable to remove this listing.");
    } finally {
      setBusyId("");
    }
  }

  const calendarProperties = (calendarData?.properties || []).filter((property) =>
    property.status === "active" ||
    calendarData.connections.some((connection) => connection.property_id === property.id) ||
    calendarData.blocks.some((block) => block.property_id === property.id) ||
    calendarData.overrides.some((override) => override.property_id === property.id)
  );
  const filteredPolicyListings = marketplaceListings.filter((property) =>
    `${property.title || ""} ${property.city || ""}`.toLowerCase().includes(policyQuery.trim().toLowerCase())
  );

  return (
    <main data-admin-dashboard className="min-h-screen bg-[#fffdf9] text-[#24302b]">
      <Navbar />
      <section className="mx-auto max-w-[1200px] px-5 pb-20 pt-32 sm:px-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#bd604a]">
          Mehmaan Easy operations
        </p>
        <h1 className="text-4xl font-semibold tracking-[-0.04em] sm:text-5xl">
          Admin workspace
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[#65716a]">
          Review host submissions before publishing and respond to guest
          questions through the support queue.
        </p>

        <div className="mt-8 flex gap-2 overflow-x-auto border-b border-[#e8e7e1]">
          {[
            ["properties", `Property reviews (${properties.length})`],
            ["manage", `Marketplace listings (${marketplaceListings.length})`],
            ["calendar", "Calendar sync"],
            ["policies", "Listing policies"],
            ["payouts", "Payouts"],
            ["enquiries", `Guest questions (${enquiries.length})`],
            ["bookings", "Bookings"],
            ["experiences", "Experiences"],
            ["site-media", "Home page images"],
          ].map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              onClick={() => selectTab(tab)}
              className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold ${
                activeTab === tab
                  ? "border-[#bd604a] text-[#bd604a]"
                  : "border-transparent text-[#65716a]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {!authLoading && !user && (
          <div className="mt-8 rounded-2xl border border-[#e5c6bb] bg-white p-5 text-sm text-[#34433b]">
            Sign in with your configured admin account to continue.
          </div>
        )}
        {error && (
          <div role="alert" className="mt-8 rounded-2xl bg-[#fff1ed] p-4 text-sm text-[#8d392c]">
            {error}
          </div>
        )}
        {message && (
          <div role="status" className="mt-8 rounded-2xl bg-[#edf5ef] p-4 text-sm text-[#2b5e3c]">
            {message}
          </div>
        )}

        {loading ? (
          <div className="mt-10 grid gap-5">
            {[0, 1].map((item) => (
              <div key={item} className="h-64 animate-pulse rounded-3xl bg-[#f0eee8]" />
            ))}
          </div>
        ) : ["manage", "policies"].includes(activeTab) && marketplaceLoading ? (
          <div className="mt-10 grid gap-5">
            {[0, 1].map((item) => (
              <div key={item} className="h-48 animate-pulse rounded-3xl bg-[#f0eee8]" />
            ))}
          </div>
        ) : !user ? (
          <EmptyState title="Admin sign-in required" detail="Sign in with an admin account to open this workspace." />
        ) : user && !error && activeTab === "properties" && properties.length === 0 ? (
          <EmptyState title="Review queue is clear" detail="No pending property reviews." />
        ) : user && !error && activeTab === "manage" && marketplaceListings.length === 0 ? (
          <EmptyState title="No live marketplace listings" detail="Approved stays available to guests will appear here." />
        ) : user && !error && activeTab === "enquiries" && enquiries.length === 0 ? (
          <EmptyState title="No guest questions" detail="New pre-booking questions appear here." />
        ) : activeTab === "experiences" ? (
          <AdminExperienceManager />
        ) : activeTab === "site-media" ? (
          <AdminSiteMediaManager />
        ) : activeTab === "calendar" ? (
          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="flex items-center gap-2 text-xl font-semibold">
                  <CalendarDays size={20} className="text-[#376247]" />
                  Calendar connections & availability
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-[#65716a]">
                  Monitor host ICS feeds, upcoming external blocks and manual date overrides.
                  Feed URLs are kept private in this overview.
                </p>
              </div>
              <button
                type="button"
                disabled={!user || calendarLoading}
                onClick={loadCalendar}
                className="inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] px-4 py-2.5 text-sm font-semibold text-[#34433b] disabled:opacity-50"
              >
                <RefreshCw size={15} className={calendarLoading ? "animate-spin" : ""} />
                Refresh
              </button>
            </div>
            {calendarData && (
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <SummaryCard label="Connected feeds" value={calendarData.connections.length} />
                <SummaryCard label="Upcoming external blocks" value={calendarData.blocks.length} />
                <SummaryCard
                  label="Unavailable date overrides"
                  value={calendarData.overrides.filter((override) => !override.available).length}
                />
              </div>
            )}
            {calendarLoading && !calendarData ? (
              <div className="mt-5 grid gap-4">
                {[0, 1].map((item) => (
                  <div key={item} className="h-48 animate-pulse rounded-3xl bg-[#f0eee8]" />
                ))}
              </div>
            ) : !user ? (
              <EmptyState title="Admin sign-in required" detail="Sign in with an admin account to view calendar operations." />
            ) : calendarProperties.length === 0 ? (
              <EmptyState title="No calendar activity" detail="Active listings and connected calendar feeds will appear here." />
            ) : (
              <div className="mt-5 grid gap-4">
                {calendarProperties.map((property) => {
                  const connections = calendarData.connections.filter((item) => item.property_id === property.id);
                  const blocks = calendarData.blocks.filter((item) => item.property_id === property.id);
                  const overrides = calendarData.overrides.filter((item) => item.property_id === property.id);
                  return (
                    <article key={property.id} className="rounded-3xl border border-[#e8e7e1] bg-white p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-[#29352f]">{property.title || "Untitled stay"}</h3>
                          <p className="mt-1 text-sm text-[#65716a]">
                            {[property.city, property.verificationStatus || property.status].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <a
                          href={`/api/calendar/${property.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] px-3 py-2 text-xs font-semibold text-[#34433b]"
                        >
                          View ICS feed <ExternalLink size={13} />
                        </a>
                      </div>
                      <div className="mt-4 grid gap-4 md:grid-cols-3">
                        <section className="rounded-2xl bg-[#f7f5f1] p-4">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-[#526058]">
                            External calendars ({connections.length})
                          </h4>
                          {connections.length ? (
                            <ul className="mt-3 space-y-3">
                              {connections.map((connection) => (
                                <li key={connection.id} className="text-xs leading-5 text-[#526058]">
                                  <span className="font-semibold text-[#29352f]">
                                    {connection.name} · {connection.platform}
                                  </span>
                                  <span className="block">
                                    {connection.has_error
                                      ? "Needs attention · last sync failed"
                                      : connection.last_synced_at
                                        ? `Last synced ${new Date(connection.last_synced_at).toLocaleString("en-IN")}`
                                        : "Waiting for first sync"}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-3 text-xs text-[#758078]">No external feed connected.</p>
                          )}
                        </section>
                        <section className="rounded-2xl bg-[#f7f5f1] p-4">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-[#526058]">
                            Upcoming external blocks ({blocks.length})
                          </h4>
                          {blocks.length ? (
                            <ul className="mt-3 space-y-2 text-xs leading-5 text-[#526058]">
                              {blocks.slice(0, 5).map((block, index) => (
                                <li key={`${block.check_in}-${block.check_out}-${index}`}>
                                  <strong>{calendarDateLabel(block.check_in)} – {calendarDateLabel(block.check_out)}</strong>
                                  {block.summary ? ` · ${block.summary}` : ""}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-3 text-xs text-[#758078]">No upcoming imported blocks.</p>
                          )}
                        </section>
                        <section className="rounded-2xl bg-[#f7f5f1] p-4">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-[#526058]">
                            Manual date overrides ({overrides.length})
                          </h4>
                          {overrides.length ? (
                            <ul className="mt-3 space-y-2 text-xs leading-5 text-[#526058]">
                              {overrides.slice(0, 5).map((override) => (
                                <li key={override.calendar_date}>
                                  <strong>{calendarDateLabel(override.calendar_date)}</strong>
                                  {` · ${override.available ? "Available" : "Unavailable"}`}
                                  {override.nightly_price ? ` · ₹${Number(override.nightly_price).toLocaleString("en-IN")}` : ""}
                                  {override.note ? ` · ${override.note}` : ""}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-3 text-xs text-[#758078]">No future date overrides.</p>
                          )}
                        </section>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === "policies" ? (
          <section className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">Live listing policies</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-[#65716a]">
                  Review the rates, cancellation terms, house rules and safety disclosures guests see.
                  Hosts manage these settings from their listing workspace.
                </p>
              </div>
              <input
                type="search"
                value={policyQuery}
                onChange={(event) => setPolicyQuery(event.target.value)}
                placeholder="Search live listings"
                aria-label="Search live listings"
                className="w-full rounded-xl border border-[#d8d9d2] bg-white px-4 py-2.5 text-sm text-[#29352f] outline-none focus:border-[#bd604a] sm:w-64"
              />
            </div>
            {!user ? (
              <EmptyState title="Admin sign-in required" detail="Sign in with an admin account to review live listing policies." />
            ) : filteredPolicyListings.length === 0 ? (
              <EmptyState
                title={marketplaceListings.length ? "No matching listings" : "No live listing policies"}
                detail={marketplaceListings.length ? "Try a different listing or city name." : "Approved stays and their guest-facing policies will appear here."}
              />
            ) : (
              <div className="mt-5 grid gap-4">
                {filteredPolicyListings.map((property) => {
                  const rules = property.houseRules || {};
                  const safety = property.safetyRules || {};
                  const disclosures = Object.entries(safety)
                    .filter(([key, enabled]) => key !== "notes" && enabled === true)
                    .map(([key]) => key.replaceAll(/([A-Z])/g, " $1"));
                  return (
                    <article key={property._id} className="rounded-3xl border border-[#e8e7e1] bg-white p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h3 className="font-semibold text-[#29352f]">{property.title}</h3>
                          <p className="mt-1 text-sm text-[#65716a]">
                            {property.propertyType || property.category} · {property.city}
                          </p>
                        </div>
                        <a
                          href={`/property/${property._id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] px-3 py-2 text-xs font-semibold text-[#34433b]"
                        >
                          View guest listing <ExternalLink size={13} />
                        </a>
                      </div>
                      <div className="mt-4 grid gap-4 text-xs leading-5 sm:grid-cols-2 lg:grid-cols-4">
                        <PolicyDetail
                          label="Rates & minimum stay"
                          value={`₹${Number(property.price).toLocaleString("en-IN")} / ${property.priceBasis || "night"} · ${property.minimumNights || 1} night minimum${property.weekendPrice ? ` · Weekend ₹${Number(property.weekendPrice).toLocaleString("en-IN")}` : ""}`}
                        />
                        <PolicyDetail
                          label="Discounts"
                          value={`Weekly ${property.discounts?.weekly || 0}% · Monthly ${property.discounts?.monthly || 0}% · Last minute ${property.discounts?.lastMinute || 0}%`}
                        />
                        <PolicyDetail
                          label="Cancellation & check-in"
                          value={`${property.cancellationPolicy || "Flexible"} · ${property.checkInTime || "14:00"} check-in / ${property.checkOutTime || "11:00"} check-out`}
                        />
                        <PolicyDetail
                          label="Extra guest pricing"
                          value={property.extraGuestPricing?.enabled
                            ? `₹${Number(property.extraGuestPricing.extraGuestFee || 0).toLocaleString("en-IN")} per extra guest/night`
                            : "Not enabled"}
                        />
                        <PolicyDetail
                          label="House rules"
                          value={[
                            rules.smoking ? "Smoking allowed" : "No smoking",
                            rules.pets ? "Pets allowed" : "No pets",
                            rules.parties ? "Parties allowed" : "No parties",
                            rules.children ? "Children welcome" : "Adults only",
                            rules.outsideGuests ? "Outside guests allowed" : "No outside guests",
                            rules.quietHours && `Quiet hours ${rules.quietHours}`,
                            rules.additionalRules,
                          ].filter(Boolean).join(" · ")}
                        />
                        <PolicyDetail
                          label="Safety disclosures"
                          value={disclosures.length ? disclosures.join(", ") : "No equipment disclosed"}
                        />
                        <PolicyDetail label="Safety notes" value={safety.notes || "None provided"} />
                        <PolicyDetail label="Cleaning fee" value={`₹${Number(property.cleaningFee || 0).toLocaleString("en-IN")}`} />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === "payouts" ? (
          <AdminPayoutManager />
        ) : activeTab === "bookings" ? (
          <BookingPanel
            direction="admin"
            title="Booking oversight & payment review"
            emptyTitle="No booking requests"
            emptyDetail="Guest requests, payment reports, admin verification, and host decisions are visible here. Hosts handle booking decisions after payment verification."
          />
        ) : activeTab === "properties" ? (
          <div className="mt-10 grid gap-5">
            {properties.map((property) => (
              <article key={property._id} className="overflow-hidden rounded-3xl border border-[#e8e7e1] bg-white">
                <div>
                  <div className="grid grid-cols-2 gap-1 bg-[#f0eee8] sm:grid-cols-3 lg:grid-cols-4">
                    {(property.images || []).map((image, index) => (
                      <a key={`${image}-${index}`} href={image} target="_blank" rel="noreferrer" aria-label={`Open full-size photo ${index + 1}`}>
                        <img src={image} alt={`${property.title} photo ${index + 1}`} className="h-36 w-full object-cover sm:h-40" />
                      </a>
                    ))}
                    {!property.images?.length && (
                      <div className="col-span-full flex h-36 items-center justify-center text-sm text-[#758078]">
                        No photos attached
                      </div>
                    )}
                  </div>
                  <div className="p-5 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f8eee8] px-3 py-1.5 text-xs font-semibold text-[#9b503e]">
                        <Clock3 size={14} />
                        {property.verificationStatus || "Legacy listing · needs review"}
                      </span>
                    </div>
                    <h2 className="mt-4 text-xl font-semibold text-[#29352f]">{property.title}</h2>
                    <p className="mt-1 text-sm text-[#65716a]">
                      {property.propertyType || "Stay"} · {property.city}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-[#34433b]">
                      ₹{Number(property.price).toLocaleString("en-IN")} / {property.priceBasis || "night"}
                    </p>
                    <section className="mt-5">
                      <h3 className="text-sm font-semibold text-[#34433b]">About this stay</h3>
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#65716a]">{property.description}</p>
                    </section>
                    <section className="mt-5">
                      <h3 className="text-sm font-semibold text-[#34433b]">Listing details</h3>
                      <dl className="mt-2 grid gap-x-5 gap-y-2 rounded-2xl bg-[#f7f5f1] p-4 text-xs text-[#526058] sm:grid-cols-2">
                        <Detail label="Guests" value={property.capacity || 2} />
                        <Detail label="Bedrooms" value={property.bedrooms ?? 0} />
                        <Detail label="Bathrooms" value={property.bathrooms ?? 0} />
                        <Detail label="Area" value={property.area ? `${property.area} sq ft` : "Not provided"} />
                        <Detail label="Full address" value={[property.address, property.city, property.pincode].filter(Boolean).join(", ")} />
                        <Detail label="Host email" value={property.ownerEmail} />
                        <Detail label="Tourism license ID" value={property.tourismLicenseId || "Not provided"} />
                        <Detail label="Cleaning fee" value={`₹${Number(property.cleaningFee || 0).toLocaleString("en-IN")}`} />
                        <Detail label="Weekend rate" value={property.weekendPrice ? `₹${Number(property.weekendPrice).toLocaleString("en-IN")}` : "Not provided"} />
                        <Detail label="Minimum nights" value={property.minimumNights || 1} />
                        <Detail label="Beds" value={property.beds || 0} />
                        <Detail label="Guest access" value={property.propertyKind || "Entire place"} />
                        <Detail label="Check-in / check-out" value={`${property.checkInTime || "14:00"} / ${property.checkOutTime || "11:00"}`} />
                        <Detail label="Cancellation" value={property.cancellationPolicy || "flexible"} />
                        <Detail label="Exact map pin" value={property.location?.coordinates?.join(", ") || "Not provided"} />
                        <Detail label="Public exact pin" value={property.shareExactLocation ? "Yes" : "No"} />
                      </dl>
                    </section>
                    {property.amenities?.length > 0 && (
                      <section className="mt-5">
                        <h3 className="text-sm font-semibold text-[#34433b]">Amenities and features</h3>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {property.amenities.map((amenity) => (
                            <span key={amenity} className="rounded-full bg-[#edf5ef] px-3 py-1.5 text-xs text-[#376247]">{amenity}</span>
                          ))}
                          {property.petFriendly && <span className="rounded-full bg-[#edf5ef] px-3 py-1.5 text-xs text-[#376247]">Pet friendly</span>}
                        </div>
                      </section>
                    )}
                    <section className="mt-5">
                      <h3 className="text-sm font-semibold text-[#34433b]">Rates, stay rules & safety</h3>
                      <dl className="mt-2 grid gap-x-5 gap-y-2 rounded-2xl bg-[#f7f5f1] p-4 text-xs text-[#526058] sm:grid-cols-2">
                        <Detail label="Weekend rate" value={property.weekendPrice ? `₹${Number(property.weekendPrice).toLocaleString("en-IN")}` : "Standard rate"} />
                        <Detail label="Minimum nights" value={property.minimumNights || 1} />
                        <Detail label="Extra guest pricing" value={property.extraGuestPricing?.enabled ? `₹${Number(property.extraGuestPricing.extraGuestFee || 0).toLocaleString("en-IN")} per extra guest/night` : "Disabled"} />
                        <Detail label="Discounts" value={property.discounts ? `Weekly ${property.discounts.weekly || 0}% · Monthly ${property.discounts.monthly || 0}% · Last minute ${property.discounts.lastMinute || 0}%` : "None"} />
                        <Detail label="House rules" value={property.houseRules ? [
                          property.houseRules.smoking ? "Smoking allowed" : "No smoking",
                          property.houseRules.pets ? "Pets allowed" : "No pets",
                          property.houseRules.parties ? "Parties allowed" : "No parties",
                          property.houseRules.children ? "Children welcome" : "Adults only",
                          property.houseRules.outsideGuests ? "Outside guests allowed" : "No outside guests",
                          property.houseRules.quietHours && `Quiet hours: ${property.houseRules.quietHours}`,
                          property.houseRules.additionalRules,
                        ].filter(Boolean).join(" · ") : "No rules provided"} />
                        <Detail label="Safety equipment" value={property.safetyRules ? Object.entries(property.safetyRules).filter(([key, enabled]) => key !== "notes" && enabled === true).map(([key]) => key.replaceAll(/([A-Z])/g, " $1")).join(", ") || "Not specified" : "Not specified"} />
                        <Detail label="Safety notes" value={property.safetyRules?.notes || "Not provided"} />
                        <Detail label="Cancellation policy" value={property.cancellationPolicy || "Flexible"} />
                        <Detail label="Check-in / check-out" value={`${property.checkInTime || "14:00"} / ${property.checkOutTime || "11:00"}`} />
                      </dl>
                    </section>
                    <label className="mt-5 block text-xs font-semibold text-[#526058]">
                      Assign collection before approval
                      <select
                        value={tiers[property._id] || property.stayTier || "Easy"}
                        onChange={(event) => setTiers((current) => ({ ...current, [property._id]: event.target.value }))}
                        className="mt-2 w-full rounded-xl border border-[#e0e1dc] bg-white p-3 text-sm font-normal text-[#29352f] outline-none focus:border-[#bd604a]"
                      >
                        {["Classic", "Easy", "Royal"].map((tier) => <option key={tier} value={tier}>{tier}</option>)}
                      </select>
                    </label>
                    <label className="mt-5 block text-xs font-semibold text-[#526058]">
                      Review / improvement notes
                      <textarea
                        value={notes[property._id] || ""}
                        onChange={(event) =>
                          setNotes((values) => ({ ...values, [property._id]: event.target.value }))
                        }
                        maxLength={2000}
                        rows={2}
                        className="mt-2 w-full resize-y rounded-xl border border-[#e0e1dc] p-3 text-sm font-normal outline-none focus:border-[#bd604a]"
                        placeholder="Add actionable feedback if this stay needs improvements."
                      />
                    </label>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={busyId === property._id}
                        onClick={() => reviewProperty(property, "approve")}
                        className="rounded-full bg-[#20372f] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d4a40] disabled:opacity-50"
                      >
                        Approve & publish as {tiers[property._id] || property.stayTier || "Easy"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === property._id}
                        onClick={() => reviewProperty(property, "reject")}
                        className="inline-flex items-center gap-2 rounded-full border border-[#e5c6bb] px-5 py-2.5 text-sm font-semibold text-[#8d392c] transition hover:bg-[#fff1ed] disabled:opacity-50"
                      >
                        <ShieldAlert size={15} />
                        Reject with notes
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : activeTab === "manage" ? (
          <div className="mt-10 grid gap-4">
            {marketplaceListings.map((property) => (
              <article key={property._id} className="flex flex-col gap-4 rounded-3xl border border-[#e8e7e1] bg-white p-4 sm:flex-row sm:items-center sm:p-5">
                <img
                  src={property.images?.[0] || "/logo.png"}
                  alt=""
                  className="h-44 w-full rounded-2xl object-cover sm:h-24 sm:w-32"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold text-[#29352f]">{property.title}</h2>
                  <p className="mt-1 text-sm text-[#65716a]">
                    {property.propertyType || property.category} · {property.city}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-[#34433b]">
                    ₹{Number(property.price).toLocaleString("en-IN")} / {property.priceBasis || "night"}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#65716a]">
                    <span className="rounded-full bg-[#f7f5f1] px-2.5 py-1">Minimum {property.minimumNights || 1} nights</span>
                    <span className="rounded-full bg-[#f7f5f1] px-2.5 py-1">{property.propertyKind || "Entire place"}</span>
                    <span className="rounded-full bg-[#f7f5f1] px-2.5 py-1">{property.cancellationPolicy || "flexible"} cancellation</span>
                  </div>
                  <details className="mt-4 rounded-2xl bg-[#f7f5f1] p-4">
                    <summary className="cursor-pointer text-xs font-semibold text-[#34433b]">Review listing policies & stay settings</summary>
                    <dl className="mt-3 grid gap-x-5 gap-y-2 text-xs text-[#526058] sm:grid-cols-2">
                      <Detail label="Weekend rate" value={property.weekendPrice ? `₹${Number(property.weekendPrice).toLocaleString("en-IN")}` : "Standard nightly rate"} />
                      <Detail label="Cleaning fee" value={`₹${Number(property.cleaningFee || 0).toLocaleString("en-IN")}`} />
                      <Detail label="Capacity / beds" value={`${property.capacity || 1} guests · ${property.beds || 0} beds`} />
                      <Detail label="Discounts" value={`Weekly ${property.discounts?.weekly || 0}% · Monthly ${property.discounts?.monthly || 0}% · Last-minute ${property.discounts?.lastMinute || 0}%`} />
                      <Detail label="House rules" value={property.houseRules ? [
                        property.houseRules.smoking ? "Smoking permitted" : "No smoking",
                        property.houseRules.pets ? "Pets permitted" : "No pets",
                        property.houseRules.parties ? "Parties permitted" : "No parties",
                        property.houseRules.children ? "Children welcome" : "Adults only",
                        property.houseRules.outsideGuests ? "Outside guests permitted" : "No outside guests",
                        property.houseRules.quietHours && `Quiet hours ${property.houseRules.quietHours}`,
                      ].filter(Boolean).join(" · ") : "No house rules submitted"} />
                      <Detail label="Safety disclosures" value={property.safetyRules ? Object.entries(property.safetyRules).filter(([key, enabled]) => key !== "notes" && enabled).map(([key]) => key.replaceAll(/([A-Z])/g, " $1")).join(", ") || "No safety equipment disclosed" : "No safety details submitted"} />
                      <Detail label="Safety notes" value={property.safetyRules?.notes || "None"} />
                      <Detail label="Check-in / check-out" value={`${property.checkInTime || "14:00"} / ${property.checkOutTime || "11:00"}`} />
                    </dl>
                  </details>
                </div>
                <div className="flex flex-wrap gap-2 sm:flex-col sm:items-end">
                  <a href={`/property/${property._id}`} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center rounded-full border border-[#d8d9d2] px-4 py-2.5 text-sm font-semibold text-[#34433b]">View listing</a>
                  <button
                    type="button"
                    disabled={busyId === property._id}
                    onClick={() => removeMarketplaceListing(property)}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#e5c6bb] px-4 py-2.5 text-sm font-semibold text-[#8d392c] transition hover:bg-[#fff1ed] disabled:opacity-50"
                  >
                    <Trash2 size={15} />
                    {busyId === property._id ? "Removing…" : "Remove"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-10 grid gap-4">
            {enquiries.map((enquiry) => (
              <article key={enquiry._id} className="rounded-3xl border border-[#e8e7e1] bg-white p-5 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#bd604a]">
                      {enquiry.propertyTitle || "Stay enquiry"}
                    </p>
                    <h2 className="mt-2 text-lg font-semibold text-[#29352f]">{enquiry.buyerName}</h2>
                    <p className="mt-1 text-sm text-[#65716a]">
                      <a className="underline" href={`mailto:${enquiry.buyerEmail}`}>{enquiry.buyerEmail}</a>
                      {" · "}
                      <a className="underline" href={`tel:${enquiry.buyerPhone}`}>{enquiry.buyerPhone}</a>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === enquiry._id}
                    onClick={() => markEnquiryReviewed(enquiry)}
                    className="rounded-full border border-[#d8d9d2] px-4 py-2 text-sm font-semibold text-[#34433b] hover:bg-[#f7f5f1] disabled:opacity-50"
                  >
                    Mark reviewed
                  </button>
                </div>
                <p className="mt-5 whitespace-pre-wrap rounded-2xl bg-[#f7f5f1] p-4 text-sm leading-6 text-[#526058]">
                  {enquiry.message || "The guest would like more information about this stay."}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function EmptyState({ title, detail }) {
  return (
    <div className="mt-10 rounded-3xl border border-[#e8e7e1] bg-white px-6 py-16 text-center">
      <BadgeCheck className="mx-auto text-[#5b8a68]" size={30} />
      <h2 className="mt-4 text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-[#758078]">{detail}</p>
    </div>
  );
}

function SummaryCard({ label, value }) {
  return (
    <div className="rounded-2xl border border-[#e8e7e1] bg-white p-4">
      <p className="text-xs font-medium text-[#758078]">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-[#29352f]">{value}</p>
    </div>
  );
}

function PolicyDetail({ label, value }) {
  return (
    <div className="rounded-2xl bg-[#f7f5f1] p-3">
      <p className="font-semibold text-[#34433b]">{label}</p>
      <p className="mt-1 break-words text-[#526058]">{value || "Not provided"}</p>
    </div>
  );
}

function Detail({ label, value }) {
  return (
    <div>
      <dt className="font-semibold text-[#34433b]">{label}</dt>
      <dd className="mt-0.5 break-words">{value || "Not provided"}</dd>
    </div>
  );
}

function calendarDateLabel(value) {
  if (!value) return "Date not provided";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}
