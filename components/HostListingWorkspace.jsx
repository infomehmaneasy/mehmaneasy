"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Link2,
  LoaderCircle,
  Percent,
  Save,
  RefreshCw,
  ShieldCheck,
  Trash2,
  WalletCards,
} from "lucide-react";

const TABS = [
  "Listing",
  "Calendar",
  "Channel sync",
  "Discounts",
  "House rules & safety",
  "Cancellation",
  "Copy rules",
  "Payouts",
];
const PLATFORMS = ["Airbnb", "Booking.com", "eZee", "StayFlexi", "Agoda", "Google Calendar", "Other"];
const RULES = [
  ["smoking", "Smoking allowed"],
  ["pets", "Pets allowed"],
  ["parties", "Parties or events allowed"],
  ["children", "Children welcome"],
  ["outsideGuests", "Outside guests allowed"],
];
const SAFETY = [
  ["smokeAlarm", "Smoke alarm"],
  ["carbonMonoxideAlarm", "Carbon monoxide alarm"],
  ["fireExtinguisher", "Fire extinguisher"],
  ["firstAidKit", "First-aid kit"],
  ["securityCamera", "Security camera disclosed"],
  ["poolSafety", "Pool safety information"],
];

function initialDraft(property) {
  return {
    title: property.title || "",
    description: property.description || "",
    price: String(property.price || ""),
    weekendPrice: property.weekendPrice == null ? "" : String(property.weekendPrice),
    cleaningFee: String(property.cleaningFee || 0),
    minimumNights: String(property.minimumNights || 1),
    capacity: String(property.capacity || 1),
    beds: String(property.beds || 0),
    propertyType: property.propertyType || "Homestay",
    propertyKind: property.propertyKind || "Entire place",
    discounts: property.discounts || { weekly: 0, monthly: 0, lastMinute: 0 },
    houseRules: property.houseRules || {
      quietHours: "",
      smoking: false,
      pets: Boolean(property.petFriendly),
      parties: false,
      children: true,
      outsideGuests: false,
      additionalRules: "",
    },
    safetyRules: property.safetyRules || {},
    cancellationPolicy: property.cancellationPolicy || "flexible",
  };
}

function Field({ label, children }) {
  return (
    <label className="grid gap-1.5 text-xs font-medium text-[#526058]">
      {label}
      {children}
    </label>
  );
}

function Input({ className = "", ...props }) {
  return (
    <input
      {...props}
      className={`w-full rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm text-[#29352f] outline-none transition focus:border-[#9b804b] ${className}`}
    />
  );
}

function Textarea({ className = "", ...props }) {
  return (
    <textarea
      {...props}
      className={`w-full resize-y rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm text-[#29352f] outline-none transition focus:border-[#9b804b] ${className}`}
    />
  );
}

function Section({ title, detail, icon: Icon, children }) {
  return (
    <section className="rounded-3xl border border-[#e8e7e1] bg-white p-5 sm:p-7">
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#f7f5f1] text-[#526058]">
            <Icon size={19} />
          </span>
        )}
        <div>
          <h2 className="text-lg font-semibold text-[#29352f]">{title}</h2>
          {detail && <p className="mt-1 text-sm leading-5 text-[#758078]">{detail}</p>}
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function SaveButton({ busy, onClick, children = "Save changes", type = "button" }) {
  return (
    <button
      type={type}
      disabled={busy}
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-full bg-[#20372f] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#2d4a40] disabled:cursor-wait disabled:opacity-60"
    >
      {busy ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
      {busy ? "Saving…" : children}
    </button>
  );
}

export default function HostListingWorkspace({
  listings,
  bookings,
  fetchWithAuth,
  initialPropertyId,
  onPropertyChange,
  activeTab: selectedTab,
  onActiveTabChange,
  onSaved,
}) {
  const [propertyId, setPropertyId] = useState(initialPropertyId || listings[0]?.id || "");
  const [localActiveTab, setLocalActiveTab] = useState("Listing");
  const activeTab = selectedTab ?? localActiveTab;
  const setActiveTab = onActiveTabChange ?? setLocalActiveTab;
  const [draft, setDraft] = useState(() => listings[0] ? initialDraft(listings[0]) : null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState(false);
  const [connections, setConnections] = useState([]);
  const [calendarBlocks, setCalendarBlocks] = useState([]);
  const [calendarOverrides, setCalendarOverrides] = useState([]);
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dayAvailable, setDayAvailable] = useState(true);
  const [dayPrice, setDayPrice] = useState("");
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarName, setCalendarName] = useState("");
  const [calendarPlatform, setCalendarPlatform] = useState("Airbnb");
  const [calendarUrl, setCalendarUrl] = useState("");
  const [copyFromId, setCopyFromId] = useState("");
  const [monthOffset, setMonthOffset] = useState(0);

  const property = listings.find((item) => item.id === propertyId) || listings[0] || null;

  useEffect(() => {
    if (!listings.some((item) => item.id === propertyId)) {
      setPropertyId(listings[0]?.id || "");
    }
  }, [listings, propertyId]);

  useEffect(() => {
    if (initialPropertyId) setPropertyId(initialPropertyId);
  }, [initialPropertyId]);

  useEffect(() => {
    if (property) setDraft(initialDraft(property));
  }, [property]);

  useEffect(() => {
    if (!propertyId || !["Calendar", "Channel sync"].includes(activeTab)) return;
    let active = true;
    (async () => {
      setCalendarLoading(true);
      setFeedback("");
      setFeedbackError(false);
      try {
        const [syncResponse, overrideResponse] = await Promise.all([
        fetchWithAuth(`/api/host/calendar-sync?propertyId=${encodeURIComponent(propertyId)}`),
        fetchWithAuth(`/api/host/calendar?propertyId=${encodeURIComponent(propertyId)}`),
        ]);
        const [data, overrideData] = await Promise.all([syncResponse.json(), overrideResponse.json()]);
        if (!syncResponse.ok) throw new Error(data.error || "Unable to load calendar data.");
        if (!overrideResponse.ok) throw new Error(overrideData.error || "Unable to load availability settings.");
        if (active) {
          setConnections(data.connections || []);
          setCalendarBlocks(data.blocks || []);
          setCalendarOverrides(overrideData.overrides || []);
        }
      } catch (error) {
        if (active) {
          setFeedback(error.message || "Unable to load calendar data.");
          setFeedbackError(true);
        }
      } finally {
        if (active) setCalendarLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [activeTab, fetchWithAuth, propertyId]);

  const setField = (field, value) => setDraft((current) => ({ ...current, [field]: value }));

  async function save(fields, successMessage = "Changes saved.") {
    if (!property || !fields || !Object.keys(fields).length) return;
    setBusy(true);
    setFeedback("");
    setFeedbackError(false);
    try {
      const response = await fetchWithAuth(`/api/properties/${property.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save these changes.");
      const saved = { ...property, ...data.property, id: property.id, _id: property.id };
      setDraft(initialDraft(saved));
      onSaved(saved);
      setFeedback(successMessage);
    } catch (error) {
      setFeedback(error.message || "Unable to save these changes.");
      setFeedbackError(true);
    } finally {
      setBusy(false);
    }
  }

  async function addCalendar(event) {
    event.preventDefault();
    setBusy(true);
    setFeedback("");
    setFeedbackError(false);
    try {
      const response = await fetchWithAuth("/api/host/calendar-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId,
          name: calendarName,
          platform: calendarPlatform,
          importUrl: calendarUrl,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to connect this calendar.");
      setCalendarName("");
      setCalendarUrl("");
      setFeedback(`${data.imported} dates imported from ${calendarPlatform}.`);
      setConnections((current) => [data.connection, ...current]);
      await reloadCalendar();
    } catch (error) {
      setFeedback(error.message || "Unable to connect this calendar.");
      setFeedbackError(true);
    } finally {
      setBusy(false);
    }
  }

  async function reloadCalendar() {
    const response = await fetchWithAuth(`/api/host/calendar-sync?propertyId=${encodeURIComponent(propertyId)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to refresh calendar data.");
    setConnections(data.connections || []);
    setCalendarBlocks(data.blocks || []);
    const overridesResponse = await fetchWithAuth(`/api/host/calendar?propertyId=${encodeURIComponent(propertyId)}`);
    const overridesData = await overridesResponse.json();
    if (!overridesResponse.ok) throw new Error(overridesData.error || "Unable to refresh availability.");
    setCalendarOverrides(overridesData.overrides || []);
  }

  async function syncCalendarConnection(connectionId) {
    setBusy(true);
    setFeedback("");
    setFeedbackError(false);
    try {
      const response = await fetchWithAuth("/api/host/calendar-sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync", propertyId, connectionId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to sync this calendar.");
      setFeedback(`${data.imported} dates refreshed from ${data.connection.name}.`);
      await reloadCalendar();
    } catch (error) {
      setFeedback(error.message || "Unable to sync this calendar.");
      setFeedbackError(true);
    } finally {
      setBusy(false);
    }
  }

  async function removeCalendarConnection(connection) {
    if (!window.confirm(`Remove the ${connection.name} calendar and its imported dates?`)) return;
    setBusy(true);
    setFeedback("");
    setFeedbackError(false);
    try {
      const response = await fetchWithAuth(`/api/host/calendar-sync?propertyId=${encodeURIComponent(propertyId)}&connectionId=${encodeURIComponent(connection.id)}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to remove this calendar.");
      await reloadCalendar();
      setFeedback(`${connection.name} calendar removed.`);
    } catch (error) {
      setFeedback(error.message || "Unable to remove this calendar.");
      setFeedbackError(true);
    } finally {
      setBusy(false);
    }
  }

  async function copyCalendarFeed() {
    const url = `${window.location.origin}/api/calendar/${propertyId}`;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Calendar feed link copied.");
      setFeedbackError(false);
    } catch (error) {
      setFeedback("Could not copy the feed link. Select and copy the URL manually.");
      setFeedbackError(true);
    }
  }

  async function saveCalendarDate() {
    setBusy(true);
    setFeedback("");
    setFeedbackError(false);
    try {
      const response = await fetchWithAuth("/api/host/calendar", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId,
          date: selectedDate,
          available: dayAvailable,
          nightlyPrice: dayPrice,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to save this date.");
      setCalendarOverrides((current) => [
        ...current.filter((item) => item.calendar_date !== selectedDate),
        data.override,
      ]);
      setFeedback(`Availability saved for ${selectedDate}.`);
    } catch (error) {
      setFeedback(error.message || "Unable to save this date.");
      setFeedbackError(true);
    } finally {
      setBusy(false);
    }
  }

  async function clearCalendarDate() {
    setBusy(true);
    setFeedback("");
    setFeedbackError(false);
    try {
      const response = await fetchWithAuth(`/api/host/calendar?propertyId=${encodeURIComponent(propertyId)}&date=${encodeURIComponent(selectedDate)}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to clear this date.");
      setCalendarOverrides((current) => current.filter((item) => item.calendar_date !== selectedDate));
      setDayAvailable(true);
      setDayPrice("");
      setFeedback(`Custom availability cleared for ${selectedDate}.`);
    } catch (error) {
      setFeedback(error.message || "Unable to clear this date.");
      setFeedbackError(true);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const selectedOverride = calendarOverrides.find((item) => item.calendar_date === selectedDate);
    setDayAvailable(selectedOverride ? selectedOverride.available : true);
    setDayPrice(selectedOverride?.nightly_price == null ? "" : String(selectedOverride.nightly_price));
  }, [calendarOverrides, selectedDate]);

  async function copyRules() {
    const source = listings.find((item) => item.id === copyFromId);
    if (!source || !property || source.id === property.id) return;
    await save({
      houseRules: source.houseRules || {},
      safetyRules: source.safetyRules || {},
      cancellationPolicy: source.cancellationPolicy || "flexible",
    }, "House rules, safety details and cancellation policy copied.");
  }

  const monthDate = useMemo(() => {
    const date = new Date();
    return new Date(date.getFullYear(), date.getMonth() + monthOffset, 1);
  }, [monthOffset]);
  const monthDays = useMemo(() => {
    const count = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate();
    return Array.from({ length: count }, (_, index) => new Date(monthDate.getFullYear(), monthDate.getMonth(), index + 1));
  }, [monthDate]);
  const bookedDates = [
    ...bookings.filter((booking) => booking.property_id === propertyId && ["confirmed", "completed"].includes(booking.status)),
    ...calendarBlocks,
  ];

  if (!property || !draft) {
    return (
      <section className="mt-8 rounded-3xl border border-dashed border-[#d8d5cc] bg-white px-6 py-12 text-center">
        <h2 className="text-lg font-semibold text-[#29352f]">Your listing workspace starts here</h2>
        <p className="mt-2 text-sm text-[#758078]">Create your first stay to manage rates, availability, policies and channel sync.</p>
        <Link href="/post" className="mt-5 inline-flex rounded-full bg-[#20372f] px-5 py-3 text-sm font-semibold text-white">Create a listing</Link>
      </section>
    );
  }

  return (
    <section className="mt-8" aria-label="Listing management workspace">
      <div className="flex flex-col gap-4 rounded-t-3xl border border-[#e8e7e1] bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#bd604a]">Property workspace</p>
          <h2 className="mt-1 text-xl font-semibold text-[#29352f]">Manage your listing</h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-medium text-[#65716a]">
            Active listing
            <select
              value={property.id}
              onChange={(event) => {
                setPropertyId(event.target.value);
                onPropertyChange?.(event.target.value);
                setFeedback("");
              }}
              className="mt-1 block min-w-56 rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm text-[#29352f]"
            >
              {listings.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
          <Link href={`/post?edit=${property.id}`} className="inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] px-4 py-2.5 text-sm font-semibold text-[#34433b]">
            <ExternalLink size={15} /> Full editor
          </Link>
        </div>
      </div>

      <div role="tablist" aria-label="Listing management sections" className="flex gap-1 overflow-x-auto border-x border-[#e8e7e1] bg-[#f4f4f2] px-3 pt-2">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => { setActiveTab(tab); setFeedback(""); }}
            className={`shrink-0 rounded-t-xl px-4 py-3 text-sm font-medium transition ${
              activeTab === tab ? "bg-white text-[#20372f] shadow-sm" : "text-[#65716a] hover:bg-white/70"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="rounded-b-3xl border border-t-0 border-[#e8e7e1] bg-white p-5 sm:p-7">
        {activeTab === "Listing" && (
          <div className="grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[#29352f]">Listing details & pricing</h3>
                <p className="mt-1 text-sm text-[#758078]">Keep the guest-facing details accurate and your rates up to date.</p>
              </div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${property.status === "active" ? "bg-[#edf5ef] text-[#376247]" : "bg-[#fff5e8] text-[#8b5a18]"}`}>
                {property.verificationStatus === "approved" ? (property.status === "active" ? "Live" : "Paused") : property.verificationStatus || "In review"}
              </span>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Listing title"><Input value={draft.title} maxLength={120} onChange={(event) => setField("title", event.target.value)} /></Field>
              <Field label="Property type">
                <select value={draft.propertyType} onChange={(event) => setField("propertyType", event.target.value)} className="w-full rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm">
                  {["Hotel", "Resort", "Villa", "Homestay", "Apartment", "Boutique Hotel", "Farmhouse", "Holiday Home", "Serviced Apartment"].map((item) => <option key={item}>{item}</option>)}
                </select>
              </Field>
              <Field label="Description"><Textarea rows={5} value={draft.description} maxLength={5000} onChange={(event) => setField("description", event.target.value)} className="md:col-span-2" /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Nightly rate (₹)"><Input type="number" min="1" value={draft.price} onChange={(event) => setField("price", event.target.value)} /></Field>
              <Field label="Weekend rate (₹)"><Input type="number" min="0" value={draft.weekendPrice} onChange={(event) => setField("weekendPrice", event.target.value)} placeholder="Same as nightly rate" /></Field>
              <Field label="Cleaning fee (₹)"><Input type="number" min="0" value={draft.cleaningFee} onChange={(event) => setField("cleaningFee", event.target.value)} /></Field>
              <Field label="Minimum nights"><Input type="number" min="1" max="90" value={draft.minimumNights} onChange={(event) => setField("minimumNights", event.target.value)} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Maximum guests"><Input type="number" min="1" value={draft.capacity} onChange={(event) => setField("capacity", event.target.value)} /></Field>
              <Field label="Beds"><Input type="number" min="0" value={draft.beds} onChange={(event) => setField("beds", event.target.value)} /></Field>
              <Field label="Guest access">
                <select value={draft.propertyKind} onChange={(event) => setField("propertyKind", event.target.value)} className="w-full rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm">
                  {["Entire place", "Private room", "Shared room"].map((item) => <option key={item}>{item}</option>)}
                </select>
              </Field>
              <div className="flex items-end"><SaveButton busy={busy} onClick={() => save({
                title: draft.title,
                description: draft.description,
                propertyType: draft.propertyType,
                price: Number(draft.price),
                weekendPrice: draft.weekendPrice ? Number(draft.weekendPrice) : null,
                cleaningFee: Number(draft.cleaningFee) || 0,
                minimumNights: Number(draft.minimumNights) || 1,
                capacity: Number(draft.capacity) || 1,
                beds: Number(draft.beds) || 0,
                propertyKind: draft.propertyKind,
              })} /></div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f7f5f1] p-4">
              <div className="text-sm text-[#526058]"><strong>{property.images?.length || 0} photos</strong><span className="mx-2">·</span>{property.bedrooms || 0} bedrooms<span className="mx-2">·</span>{property.bathrooms || 0} bathrooms</div>
              <Link href={`/post?edit=${property.id}`} className="text-sm font-semibold text-[#bd604a]">Edit photos, amenities & location →</Link>
            </div>
          </div>
        )}

        {activeTab === "Calendar" && (
          <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <section className="rounded-2xl border border-[#e8e7e1] p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <div><h3 className="font-semibold">{monthDate.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h3><p className="mt-1 text-xs text-[#758078]">Confirmed and externally blocked nights</p></div>
                <div className="flex gap-2">
                  <button type="button" aria-label="Previous month" onClick={() => setMonthOffset((value) => value - 1)} className="rounded-full border px-3 py-1.5">‹</button>
                  <button type="button" aria-label="Next month" onClick={() => setMonthOffset((value) => value + 1)} className="rounded-full border px-3 py-1.5">›</button>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] text-[#758078]">
                {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => <span key={`${day}-${index}`} className="py-2 font-semibold">{day}</span>)}
                {Array.from({ length: (monthDate.getDay() + 6) % 7 }, (_, index) => <span key={`empty-${index}`} />)}
                {monthDays.map((day) => {
                  const dateKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
                  const isExternallyBooked = bookedDates.some((booking) => booking.check_in <= dateKey && booking.check_out > dateKey);
                  const override = calendarOverrides.find((item) => item.calendar_date === dateKey);
                  const isBlocked = isExternallyBooked || override?.available === false;
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => setSelectedDate(dateKey)}
                      title={isExternallyBooked ? "Booked or blocked by a connected calendar" : isBlocked ? "Unavailable" : override?.nightly_price ? `Custom rate: ₹${Number(override.nightly_price).toLocaleString("en-IN")}` : "Available"}
                      className={`rounded-xl py-2.5 transition ${selectedDate === dateKey ? "ring-2 ring-[#9b804b]" : ""} ${isBlocked ? "bg-[#f6e5df] font-semibold text-[#8d392c]" : override?.nightly_price ? "bg-[#edf5ef] font-semibold text-[#376247]" : "text-[#34433b] hover:bg-[#f7f5f1]"}`}
                    >
                      {day.getDate()}
                    </button>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-4 text-xs text-[#65716a]"><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#f6e5df]" />Unavailable</span><span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-[#fff]" />Available</span></div>
              <div className="mt-5 grid gap-3 border-t border-[#eeeeea] pt-4 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
                <Field label={`Selected date · ${selectedDate}`}>
                  <select value={dayAvailable ? "available" : "unavailable"} onChange={(event) => setDayAvailable(event.target.value === "available")} className="w-full rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm">
                    <option value="available">Available</option>
                    <option value="unavailable">Unavailable</option>
                  </select>
                </Field>
                <Field label="Custom nightly rate (₹)">
                  <Input type="number" min="1" value={dayPrice} onChange={(event) => setDayPrice(event.target.value)} placeholder="Use standard rate" />
                </Field>
                <SaveButton busy={busy} onClick={saveCalendarDate}>Save date</SaveButton>
                <button type="button" disabled={busy} onClick={clearCalendarDate} className="rounded-full border border-[#d8d9d2] px-4 py-2.5 text-sm font-semibold text-[#526058] disabled:opacity-50">Clear</button>
              </div>
            </section>
            <section className="rounded-2xl bg-[#f7f5f1] p-5">
              <CalendarDays size={20} className="text-[#376247]" />
              <h3 className="mt-3 font-semibold">Availability overview</h3>
              {calendarLoading ? <p className="mt-3 text-sm text-[#758078]">Loading connected calendars…</p> : (
                <ul className="mt-3 space-y-3 text-sm text-[#526058]">
                  <li>{bookings.filter((item) => item.property_id === propertyId && ["confirmed", "completed"].includes(item.status)).length} confirmed stays</li>
                  <li>{calendarBlocks.length} nights imported from connected calendars</li>
                  <li>{connections.length} external calendar{connections.length === 1 ? "" : "s"} connected</li>
                </ul>
              )}
              <a href={`/api/calendar/${propertyId}`} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#d8d9d2] bg-white px-4 py-2.5 text-xs font-semibold text-[#34433b]">
                <ExternalLink size={14} /> Open your .ics feed
              </a>
            </section>
          </div>
        )}

        {activeTab === "Channel sync" && (
          <div className="grid gap-5 lg:grid-cols-[1fr_0.9fr]">
            <Section title="Connect an external calendar" detail="Paste an .ics export link from Airbnb, Booking.com or another calendar platform." icon={Link2}>
              <form onSubmit={addCalendar} className="grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Calendar name"><Input required value={calendarName} onChange={(event) => setCalendarName(event.target.value)} placeholder="e.g. Airbnb" /></Field>
                  <Field label="Platform">
                    <select value={calendarPlatform} onChange={(event) => setCalendarPlatform(event.target.value)} className="w-full rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm">
                      {PLATFORMS.map((item) => <option key={item}>{item}</option>)}
                    </select>
                  </Field>
                </div>
                <Field label="External .ics link"><Input required type="url" value={calendarUrl} onChange={(event) => setCalendarUrl(event.target.value)} placeholder="https://…/calendar.ics" /></Field>
                <div><SaveButton type="submit" busy={busy}>Connect calendar</SaveButton></div>
              </form>
            </Section>
            <Section title="Your Mehmaan Easy feed" detail="Add this read-only feed to the other platform to share confirmed and blocked dates." icon={CalendarDays}>
              <code className="block break-all rounded-xl bg-[#f7f5f1] p-3 text-xs text-[#526058]">{typeof window !== "undefined" ? `${window.location.origin}/api/calendar/${propertyId}` : `/api/calendar/${propertyId}`}</code>
              <p className="mt-3 text-xs leading-5 text-[#758078]">Calendar platforms refresh feeds on their own schedules. This link exports confirmed stays and imported blocks.</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" onClick={copyCalendarFeed} className="inline-flex items-center gap-2 rounded-full bg-[#20372f] px-4 py-2.5 text-xs font-semibold text-white"><Copy size={14} />Copy feed link</button>
                <a href={`/api/calendar/${propertyId}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 px-2 py-2.5 text-xs font-semibold text-[#bd604a]">Preview calendar <ExternalLink size={14} /></a>
              </div>
            </Section>
            <section className="rounded-2xl border border-[#e8e7e1] p-5 lg:col-span-2">
              <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">Connected calendars</h3><button type="button" onClick={() => reloadCalendar().catch((error) => { setFeedback(error.message); setFeedbackError(true); })} className="text-xs font-semibold text-[#bd604a]">Refresh</button></div>
              {calendarLoading ? <p className="mt-3 text-sm text-[#758078]">Loading connections…</p> : connections.length ? (
                <div className="mt-3 grid gap-2">{connections.map((connection) => <div key={connection.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f7f5f1] p-3 text-sm"><div><strong>{connection.name}</strong><p className="text-xs text-[#758078]">{connection.platform} · {connection.last_synced_at ? new Date(connection.last_synced_at).toLocaleString("en-IN") : "Not synced"}</p>{connection.last_error && <p className="mt-1 text-xs text-[#8d392c]">{connection.last_error}</p>}</div><div className="flex items-center gap-2"><span className="mr-2 text-xs text-[#376247]">{calendarBlocks.filter((item) => item.source_connection_id === connection.id).length} date blocks</span><button type="button" disabled={busy} onClick={() => syncCalendarConnection(connection.id)} aria-label={`Sync ${connection.name}`} className="rounded-full border border-[#d8d9d2] p-2 text-[#526058] disabled:opacity-50"><RefreshCw size={14} /></button><button type="button" disabled={busy} onClick={() => removeCalendarConnection(connection)} aria-label={`Remove ${connection.name}`} className="rounded-full border border-[#e5c6bb] p-2 text-[#8d392c] disabled:opacity-50"><Trash2 size={14} /></button></div></div>)}</div>
              ) : <p className="mt-3 text-sm text-[#758078]">No external calendars connected yet.</p>}
            </section>
          </div>
        )}

        {activeTab === "Discounts" && (
          <Section title="Discounts" detail="Offer savings for longer stays or near-term availability." icon={Percent}>
            <div className="grid gap-4 sm:grid-cols-3">
              {[
                ["weekly", "Weekly stay", "Discount for stays of 7 nights or more."],
                ["monthly", "Monthly stay", "Discount for stays of 28 nights or more."],
                ["lastMinute", "Last minute", "Discount for stays booked close to check-in."],
              ].map(([key, label, detail]) => <Field key={key} label={`${label} · ${detail}`}><div className="relative"><Input type="number" min="0" max="100" value={draft.discounts[key] || 0} onChange={(event) => setField("discounts", { ...draft.discounts, [key]: Number(event.target.value) })} /><span className="absolute right-3 top-2.5 text-sm text-[#758078]">%</span></div></Field>)}
            </div>
            <div className="mt-5"><SaveButton busy={busy} onClick={() => save({ discounts: draft.discounts })} /></div>
          </Section>
        )}

        {activeTab === "House rules & safety" && (
          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="House rules" detail="Set expectations before guests request a stay." icon={ShieldCheck}>
              <div className="grid gap-2 sm:grid-cols-2">
                {RULES.map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-xl bg-[#f7f5f1] px-3 py-3 text-sm text-[#526058]"><input type="checkbox" checked={Boolean(draft.houseRules[key])} onChange={(event) => setField("houseRules", { ...draft.houseRules, [key]: event.target.checked })} />{label}</label>)}
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Quiet hours"><Input value={draft.houseRules.quietHours || ""} onChange={(event) => setField("houseRules", { ...draft.houseRules, quietHours: event.target.value })} placeholder="e.g. 10 pm – 8 am" /></Field>
                <Field label="Additional rules"><Textarea rows={3} value={draft.houseRules.additionalRules || ""} onChange={(event) => setField("houseRules", { ...draft.houseRules, additionalRules: event.target.value })} /></Field>
              </div>
            </Section>
            <Section title="Safety information" detail="Let guests know which safety equipment is available." icon={ShieldCheck}>
              <div className="grid gap-2 sm:grid-cols-2">
                {SAFETY.map(([key, label]) => <label key={key} className="flex items-center gap-2 rounded-xl bg-[#f7f5f1] px-3 py-3 text-sm text-[#526058]"><input type="checkbox" checked={Boolean(draft.safetyRules[key])} onChange={(event) => setField("safetyRules", { ...draft.safetyRules, [key]: event.target.checked })} />{label}</label>)}
              </div>
              <Field label="Safety notes"><Textarea rows={3} value={draft.safetyRules.notes || ""} onChange={(event) => setField("safetyRules", { ...draft.safetyRules, notes: event.target.value })} /></Field>
            </Section>
            <div className="lg:col-span-2"><SaveButton busy={busy} onClick={() => save({ houseRules: draft.houseRules, safetyRules: draft.safetyRules })} /></div>
          </div>
        )}

        {activeTab === "Cancellation" && (
          <Section title="Cancellation policy" detail="Choose the cancellation terms guests see before sending a request." icon={Ban}>
            <div className="grid gap-3 md:grid-cols-2">
              {[
                ["flexible", "Flexible", "Full refund until 1 day before check-in."],
                ["moderate", "Moderate", "Full refund until 5 days before check-in."],
                ["strict", "Strict", "Partial refund for early cancellations."],
                ["non-refundable", "Non-refundable", "No refund after the booking is confirmed."],
              ].map(([value, label, detail]) => <label key={value} className={`cursor-pointer rounded-2xl border p-4 ${draft.cancellationPolicy === value ? "border-[#9b804b] bg-[#fbf8f0]" : "border-[#e8e7e1]"}`}><span className="flex items-center gap-2 font-semibold text-[#29352f]"><input type="radio" name="cancellation" value={value} checked={draft.cancellationPolicy === value} onChange={() => setField("cancellationPolicy", value)} />{label}</span><span className="mt-2 block pl-6 text-sm text-[#758078]">{detail}</span></label>)}
            </div>
            <div className="mt-5"><SaveButton busy={busy} onClick={() => save({ cancellationPolicy: draft.cancellationPolicy })} /></div>
          </Section>
        )}

        {activeTab === "Copy rules" && (
          <Section title="Copy policies between stays" detail="Copy the house rules, safety checklist and cancellation policy from one of your other listings." icon={Copy}>
            {listings.length < 2 ? <p className="text-sm text-[#758078]">Add another listing before copying rules between stays.</p> : (
              <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <Field label="Copy rules from">
                  <select value={copyFromId} onChange={(event) => setCopyFromId(event.target.value)} className="w-full rounded-xl border border-[#dcded7] bg-white px-3 py-2.5 text-sm">
                    <option value="">Choose another listing</option>
                    {listings.filter((item) => item.id !== property.id).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                </Field>
                <button type="button" disabled={!copyFromId || busy} onClick={copyRules} className="inline-flex items-center justify-center gap-2 rounded-full bg-[#20372f] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Copy size={15} />Copy rules</button>
              </div>
            )}
          </Section>
        )}

        {activeTab === "Payouts" && (
          <Section title="Booking value overview" detail="These amounts are not collected by the platform. Manage bank details and manual transfer records from the host dashboard’s Payouts section." icon={WalletCards}>
            {bookings.length === 0 ? (
              <p className="rounded-xl bg-[#f7f5f1] p-4 text-sm text-[#758078]">No guest booking transactions yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead className="text-xs text-[#758078]"><tr><th className="pb-3">Guest / stay</th><th className="pb-3">Stay dates</th><th className="pb-3">Status</th><th className="pb-3 text-right">Amount</th></tr></thead>
                  <tbody>{bookings.map((item) => <tr key={item.id} className="border-t border-[#eeeeea]"><td className="py-3 pr-3"><strong>{item.guest?.name || "Guest"}</strong><span className="block text-xs text-[#758078]">{item.property?.title || property.title}</span></td><td className="py-3 pr-3 text-xs">{item.check_in} – {item.check_out}</td><td className="py-3 pr-3 capitalize">{item.status}</td><td className="py-3 text-right font-semibold">{`₹${Number(item.subtotal || 0).toLocaleString("en-IN")}`}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </Section>
        )}

        {feedback && <p role={feedbackError ? "alert" : "status"} className={`mt-4 rounded-xl px-4 py-3 text-sm ${feedbackError ? "bg-[#fff1ed] text-[#8d392c]" : "bg-[#edf5ef] text-[#376247]"}`}>{feedbackError ? feedback : <><Check size={15} className="mr-1 inline" />{feedback}</>}</p>}
      </div>
    </section>
  );
}
