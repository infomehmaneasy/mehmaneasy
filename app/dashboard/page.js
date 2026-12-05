"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  CalendarDays,
  CircleDollarSign,
  Link2,
  LogOut,
  Mail,
  MessageCircle,
  Plus,
  SlidersHorizontal,
  Trash2,
  UserRound,
} from "lucide-react";
import BookingPanel from "@/components/BookingPanel";
import HostPayoutSettings from "@/components/HostPayoutSettings";
import HostListingWorkspace from "@/components/HostListingWorkspace";
import Navbar from "@/components/Navbar";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { getSupportEmail } from "@/lib/support";

export default function DashboardPage() {
  const { user, profile, profileError, loading: authLoading, refreshProfile, setRole, fetchWithAuth, signOut } = useAuth();
  const { toggleTheme } = useTheme();
  const router = useRouter();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [upgrading, setUpgrading] = useState(false);
  const [hostBookings, setHostBookings] = useState([]);
  const [hostBookingsLoading, setHostBookingsLoading] = useState(true);
  const [hostBookingsError, setHostBookingsError] = useState("");
  const [hostBookingsRefreshing, setHostBookingsRefreshing] = useState(false);
  const [listingFilter, setListingFilter] = useState("All");
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [workspaceTab, setWorkspaceTab] = useState("Listing");
  const [workspacePropertyId, setWorkspacePropertyId] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);
  const [actionFeedback, setActionFeedback] = useState("");
  const [actionFeedbackError, setActionFeedbackError] = useState(false);
  const loadListings = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetchWithAuth(`/api/properties?ownerUid=${encodeURIComponent(user.id)}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load your stays.");
      setListings((data.properties || []).map((item) => ({ ...item, id: item._id })));
    } catch (loadError) {
      console.error("Error loading host listings:", loadError);
      setError(loadError.message || "Unable to load your stays.");
    } finally {
      setLoading(false);
    }
  }, [fetchWithAuth, user]);

  const loadHostBookings = useCallback(async (refresh = false) => {
    if (!user) {
      setHostBookingsLoading(false);
      return;
    }
    if (refresh) setHostBookingsRefreshing(true);
    else setHostBookingsLoading(true);
    setHostBookingsError("");
    try {
      const response = await fetchWithAuth("/api/bookings");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load booking requests.");
      setHostBookings(data.bookings || []);
    } catch (loadError) {
      console.error("Error loading host booking requests:", loadError);
      setHostBookingsError(loadError.message || "Unable to load booking requests.");
    } finally {
      setHostBookingsLoading(false);
      setHostBookingsRefreshing(false);
    }
  }, [fetchWithAuth, user]);

  useEffect(() => {
    if (!authLoading) {
      if (user && profile) {
        if (profile.role === "host" || profile.role === "admin") {
          loadListings();
          loadHostBookings();
        } else {
          setLoading(false);
        }
      } else setLoading(false);
    }
  }, [authLoading, user, profile, loadListings, loadHostBookings]);

  async function setAvailability(property) {
    if (property.verificationStatus !== "approved") return;
    setBusyId(property.id);
    setError("");
    const status = property.status === "active" ? "inactive" : "active";
    try {
      const response = await fetchWithAuth(`/api/properties/${property.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update availability.");
      setListings((items) =>
        items.map((item) => (item.id === property.id ? { ...item, status } : item))
      );
    } catch (updateError) {
      setError(updateError.message || "Unable to update availability.");
    } finally {
      setBusyId("");
    }
  }

  async function deleteListing(property) {
    if (!window.confirm(`Delete “${property.title}”? This cannot be undone.`)) return;
    setBusyId(property.id);
    setError("");
    try {
      const response = await fetchWithAuth(`/api/properties/${property.id}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to delete this stay.");
      setListings((items) => items.filter((item) => item.id !== property.id));
    } catch (deleteError) {
      setError(deleteError.message || "Unable to delete this stay.");
    } finally {
      setBusyId("");
    }
  }

  async function becomeHost() {
    setUpgrading(true);
    setError("");
    try {
      const response = await fetchWithAuth("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "host" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to activate host access.");
      await refreshProfile();
      try {
        window.localStorage.setItem("mehmaan-easy:view-mode", "host");
      } catch (storageError) {
        console.error("Unable to save the host workspace preference:", storageError);
      }
      toggleTheme();
    } catch (upgradeError) {
      setError(upgradeError.message || "Unable to activate host access.");
    } finally {
      setUpgrading(false);
    }
  }

  function scrollToSection(sectionId) {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openWorkspace(tab = "Listing", propertyId = "") {
    if (propertyId) setWorkspacePropertyId(propertyId);
    setWorkspaceTab(tab);
    setWorkspaceOpen(true);
    window.requestAnimationFrame(() => scrollToSection("host-listing-editor"));
  }

  async function shareListing() {
    const listing = listings.find((item) => item.verificationStatus === "approved" && item.status === "active");
    if (!listing) {
      setActionFeedback("Publish a listing before sharing it with your team.");
      setActionFeedbackError(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/property/${listing.id}`);
      setActionFeedback("Your live listing link has been copied.");
      setActionFeedbackError(false);
    } catch (shareError) {
      console.error("Unable to copy the listing link:", shareError);
      setActionFeedback("Unable to copy the listing link. Please try again.");
      setActionFeedbackError(true);
    }
  }

  async function handleSignOut() {
    try {
      await signOut();
    } catch (signOutError) {
      console.error("Unable to sign out:", signOutError);
      setError(signOutError.message || "Unable to sign out.");
    }
  }

  function switchToGuest() {
    try {
      window.localStorage.setItem("mehmaan-easy:view-mode", "guest");
    } catch (storageError) {
      console.error("Unable to save the guest workspace preference:", storageError);
    }
    toggleTheme();
    router.push("/properties");
  }

  if (authLoading) {
    return (
      <main className="min-h-screen bg-[#fffdf9]">
        <Navbar />
        <p className="pt-40 text-center text-sm text-[#65716a]">Loading your host dashboard…</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-[#fffdf9] text-[#24302b]">
        <Navbar />
        <section className="mx-auto max-w-lg px-5 py-40 text-center">
          <h1 className="text-2xl font-semibold">Log in to continue</h1>
          <p className="mt-3 text-sm text-[#65716a]">
            Sign in to manage your Mehmaan Easy listings.
          </p>
          <Link
            href="/login"
            className="mt-6 inline-flex rounded-full bg-[#20372f] px-5 py-3 text-sm font-semibold text-white"
          >
            Log in
          </Link>
        </section>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="min-h-screen bg-[#fffdf9] text-[#24302b]">
        <Navbar />
        <section className="mx-auto max-w-lg px-5 py-40 text-center">
          <h1 className="text-2xl font-semibold">Your account is still loading</h1>
          <p className="mt-3 text-sm text-[#65716a]">
            {profileError || "Refresh the page to retry loading your profile."}
          </p>
          <button
            type="button"
            onClick={() => refreshProfile().catch((refreshError) => setError(refreshError.message))}
            className="mt-5 rounded-full bg-[#20372f] px-5 py-3 text-sm font-semibold text-white"
          >
            Retry
          </button>
        </section>
      </main>
    );
  }

  if (profile.role !== "host" && profile.role !== "admin") {
    return (
      <main className="min-h-screen bg-[#fffdf9] text-[#24302b]">
        <Navbar />
        <section className="mx-auto max-w-[1200px] px-5 pb-20 pt-32 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#bd604a]">Guest dashboard</p>
              <h1 className="text-3xl font-semibold">Welcome, {profile.name?.split(" ")[0] || "traveller"}.</h1>
              <p className="mt-2 text-sm text-[#65716a]">Manage booking requests and your upcoming stays.</p>
            </div>
            <button
              type="button"
              disabled={upgrading}
              onClick={becomeHost}
              className="rounded-full border border-[#d8d9d2] px-5 py-3 text-sm font-semibold text-[#34433b] disabled:opacity-50"
            >
              {upgrading ? "Setting up…" : "Become a host"}
            </button>
          </div>
          {error && <p role="alert" className="mt-4 text-sm text-[#8d392c]">{error}</p>}
          <BookingPanel
            direction="guest"
            title="Your trips"
            emptyTitle="No trips yet"
            emptyDetail="When you request a stay, track the admin payment review and host decision here."
          />
        </section>
      </main>
    );
  }

  const pendingCount = listings.filter((listing) => listing.verificationStatus === "pending").length;
  const rejectedCount = listings.filter((listing) => listing.verificationStatus === "rejected").length;
  const isAdmin = profile.role === "admin";
  const hostBookingsOnly = hostBookings.filter((booking) => booking.direction === "host");
  const guestBookingsOnly = hostBookings.filter((booking) => booking.direction === "guest");
  const requestedBookings = hostBookingsOnly.filter((booking) => booking.status === "requested");
  const confirmedBookings = hostBookingsOnly.filter((booking) => ["confirmed", "completed"].includes(booking.status));
  const activeListings = listings.filter((listing) => listing.verificationStatus === "approved" && listing.status === "active");
  const filteredListings = listingFilter === "Live"
    ? activeListings
    : listingFilter === "In review"
      ? listings.filter((listing) => listing.verificationStatus === "pending")
      : listingFilter === "Rejected"
        ? listings.filter((listing) => listing.verificationStatus === "rejected")
        : listings;

  return (
    <main data-host-dashboard className="min-h-screen bg-white font-sans text-[#24302b]">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-[#e8e7e1] bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-[1120px] items-center justify-between gap-5 px-4 sm:px-7">
          <Link href="/dashboard" aria-label="Mehmaan Easy host dashboard" className="flex shrink-0 items-center gap-2.5">
            <img src="/logo-mark.png" alt="" className="h-9 w-9 rounded-xl object-cover" />
            <span className="hidden text-sm font-semibold tracking-tight text-[#29352f] sm:inline">mehmaan easy <span className="text-[#bd604a]">HOST</span></span>
          </Link>
          <nav aria-label="Host navigation" className="flex min-w-0 items-center gap-1 overflow-x-auto">
            <button type="button" onClick={() => scrollToSection("host-bookings")} className="rounded-full px-3 py-2 text-sm font-medium text-[#526058] hover:bg-[#f7f5f1] hover:text-[#20372f]">
              Bookings
            </button>
            <button type="button" onClick={() => scrollToSection("host-payouts")} className="rounded-full px-3 py-2 text-sm font-medium text-[#526058] hover:bg-[#f7f5f1] hover:text-[#20372f]">
              Payouts
            </button>
            <button type="button" onClick={() => scrollToSection("host-messages")} className="rounded-full px-3 py-2 text-sm font-medium text-[#526058] hover:bg-[#f7f5f1] hover:text-[#20372f]">
              <span className="inline-flex items-center gap-2"><MessageCircle size={16} /> <span className="hidden md:inline">Messages</span></span>
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("host-bookings")}
              aria-label={`${requestedBookings.length} booking request notifications`}
              title="Booking request notifications"
              className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#e8e7e1] text-[#526058] hover:bg-[#f7f5f1]"
            >
              <Bell size={17} />
              {requestedBookings.length > 0 && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#bd604a] px-1 text-[10px] font-semibold text-white">{requestedBookings.length}</span>}
            </button>
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            {isAdmin && <Link href="/admin" className="hidden rounded-full px-3 py-2 text-xs font-semibold text-[#526058] hover:bg-[#f7f5f1] lg:inline-flex">Admin</Link>}
            <button type="button" onClick={switchToGuest} className="rounded-full border border-[#e8e7e1] px-3 py-2 text-xs font-semibold text-[#34433b] transition hover:bg-[#f7f5f1] sm:px-4">
              Switch to guest
            </button>
            <button type="button" onClick={handleSignOut} aria-label="Sign out" title="Sign out" className="hidden h-10 w-10 items-center justify-center rounded-full bg-[#f7f5f1] text-[#526058] hover:bg-[#f0eee8] sm:flex">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-[1040px] px-4 pb-20 pt-24 sm:px-7">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#bd604a]">{isAdmin ? "Host workspace" : "Host dashboard"}</p>
            <h1 className="font-sans text-3xl font-semibold tracking-[-0.04em] text-[#202b26] sm:text-4xl">Your hosting</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#65716a]">Your listings, bookings and messages in one place. Manage your stays and keep everything guest-ready.</p>
          </div>
          <Link href="/post" className="inline-flex items-center gap-2 rounded-full bg-[#20372f] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#2d4a40]">
            <Plus size={16} /> List a property
          </Link>
        </div>

        {error && <p role="alert" className="mt-5 rounded-2xl bg-[#fff1ed] px-4 py-3 text-sm text-[#8d392c]">{error}</p>}

        <div className="mt-7 grid gap-3 md:grid-cols-[1.25fr_0.75fr]">
          <section id="host-profile" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#e8e7e1] bg-white p-4 shadow-[0_5px_20px_rgba(27,39,32,0.04)] sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#fff1e8] text-[#bd604a]"><UserRound size={20} /></span>
              <div className="min-w-0">
                <h2 className="font-sans text-sm font-semibold text-[#29352f]">Host account</h2>
                <p className="mt-1 truncate text-xs text-[#758078]">{profile.name || "Host"}{profile.email ? ` · ${profile.email}` : ""}</p>
              </div>
            </div>
            <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${profile.verified ? "bg-[#edf5ef] text-[#376247]" : "bg-[#fff5e8] text-[#8b5a18]"}`}>
              {profile.verified ? "Email verified" : "Verify your email"}
            </span>
          </section>
          <a href={`mailto:${getSupportEmail()}?subject=Host%20support`} className="flex items-center gap-3 rounded-2xl border border-[#e8e7e1] bg-[#fafafa] p-4 text-sm text-[#526058] transition hover:bg-[#f7f5f1] sm:p-5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff1e8] text-[#bd604a]"><Mail size={17} /></span>
            <span><strong className="block text-xs text-[#29352f]">Need a hand?</strong><span className="mt-1 block text-xs">Contact host support</span></span>
          </a>
        </div>

        <section className="mt-5 rounded-2xl border border-[#e8e7e1] bg-[#fafafa] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-sans text-lg font-semibold text-[#29352f]">Today</h2>
            <button type="button" onClick={() => scrollToSection("host-bookings")} className="text-xs font-semibold text-[#bd604a] hover:underline">All bookings</button>
          </div>
          {hostBookingsLoading || loading ? (
            <p className="mt-3 text-sm text-[#758078]">Checking your upcoming stays…</p>
          ) : requestedBookings.length || confirmedBookings.some((booking) => booking.check_in === new Date().toISOString().slice(0, 10) || booking.check_out === new Date().toISOString().slice(0, 10)) ? (
            <p className="mt-2 text-sm leading-6 text-[#526058]">
              {requestedBookings.length ? `${requestedBookings.length} booking request${requestedBookings.length === 1 ? "" : "s"} need your attention.` : "You have a check-in or check-out today."}
            </p>
          ) : (
            <p className="mt-2 text-sm leading-6 text-[#758078]">Nothing needs you today. No check-ins, check-outs, or requests need your attention.</p>
          )}
        </section>

        <section id="host-listings" className="mt-9 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-sans text-xl font-semibold text-[#29352f]">Property portfolio</h2>
              <p className="mt-1 text-xs text-[#758078]">Manage your existing listings or add a new stay.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => openWorkspace("Discounts")} className="inline-flex items-center gap-2 rounded-full bg-[#f7f5f1] px-4 py-2.5 text-xs font-semibold text-[#34433b] transition hover:bg-[#f0eee8]">
                <CircleDollarSign size={15} /> Advanced pricing
              </button>
              <button type="button" onClick={() => scrollToSection("host-profile")} className="inline-flex items-center gap-2 rounded-full border border-[#e8e7e1] px-4 py-2.5 text-xs font-semibold text-[#34433b] transition hover:bg-[#f7f5f1]">
                <UserRound size={15} /> Host profile
              </button>
              <button type="button" onClick={shareListing} className="inline-flex items-center gap-2 rounded-full border border-[#e8e7e1] px-4 py-2.5 text-xs font-semibold text-[#34433b] transition hover:bg-[#f7f5f1]">
                <Link2 size={15} /> Send link to team
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" aria-label="Filter property listings" className="flex gap-1">
              {[
                ["All", listings.length],
                ["Live", activeListings.length],
                ["In review", pendingCount],
                ["Rejected", rejectedCount],
              ].map(([filter, count]) => (
                <button key={filter} type="button" role="tab" aria-selected={listingFilter === filter} onClick={() => setListingFilter(filter)} className={`rounded-full px-3 py-2 text-xs font-semibold transition ${listingFilter === filter ? "bg-[#f0eee8] text-[#29352f]" : "text-[#758078] hover:bg-[#fafafa]"}`}>
                  {filter} ({loading ? "—" : count})
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-expanded={guideOpen}
                aria-controls="host-platform-guide"
                onClick={() => setGuideOpen((open) => !open)}
                className="inline-flex items-center gap-2 rounded-full border border-[#e8e7e1] px-3 py-2 text-xs font-semibold text-[#34433b] transition hover:bg-[#f7f5f1]"
              >
                <BookOpen size={14} /> {guideOpen ? "Close guide" : "Platform guide"}
              </button>
              {isAdmin && <Link href="/admin" className="text-xs font-semibold text-[#bd604a] lg:hidden">Admin workspace</Link>}
            </div>
          </div>

          {guideOpen && (
            <section id="host-platform-guide" aria-label="Host platform guide" className="mt-4 grid gap-3 rounded-2xl border border-[#e8e7e1] bg-[#fafafa] p-4 sm:grid-cols-2 sm:p-5">
              {[
                ["1", "Complete your listing", "Add accurate details, a map pin and at least three photos, then submit it for review.", `/post${listings[0] ? `?edit=${listings[0].id}` : ""}`],
                ["2", "Set availability", "Use each listing’s calendar to block dates, set special rates or sync an external calendar.", ""],
                ["3", "Tune your pricing", "Set weekend rates, discounts, minimum nights and cancellation terms in the listing workspace.", ""],
                ["4", "Stay on top of bookings", "Review guest requests here. Guest contact options are available after a booking is confirmed.", "#host-bookings"],
              ].map(([step, title, detail, href]) => (
                <article key={step} className="rounded-xl border border-[#e8e7e1] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#bd604a]">Step {step}</p>
                  <h3 className="mt-1 text-sm font-semibold text-[#29352f]">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-[#758078]">{detail}</p>
                  {step === "2" && <button type="button" onClick={() => openWorkspace("Calendar", listings[0]?.id)} className="mt-3 text-xs font-semibold text-[#bd604a] hover:underline">Open calendar</button>}
                  {step === "3" && <button type="button" onClick={() => openWorkspace("Discounts", listings[0]?.id)} className="mt-3 text-xs font-semibold text-[#bd604a] hover:underline">Open pricing</button>}
                  {href && <Link href={href} className="mt-3 inline-block text-xs font-semibold text-[#bd604a] hover:underline">{step === "4" ? "View bookings" : listings.length ? "Edit listing" : "Create listing"}</Link>}
                </article>
              ))}
            </section>
          )}

          {actionFeedback && <p role={actionFeedbackError ? "alert" : "status"} className={`mt-3 rounded-xl px-4 py-3 text-xs ${actionFeedbackError ? "bg-[#fff1ed] text-[#8d392c]" : "bg-[#edf5ef] text-[#376247]"}`}>{actionFeedback}</p>}

          {loading ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {[0, 1].map((item) => <div key={item} className="h-64 animate-pulse rounded-2xl bg-[#f0eee8]" />)}
            </div>
          ) : filteredListings.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-[#d8d5cc] bg-white px-6 py-12 text-center">
              <h3 className="font-sans text-lg font-semibold text-[#29352f]">{listings.length ? `No ${listingFilter.toLowerCase()} listings` : "Your first stay starts here"}</h3>
              <p className="mt-2 text-sm text-[#758078]">{listings.length ? "Try another filter to see your other stays." : "Add your property details and submit them for quality review."}</p>
              {!listings.length && <Link href="/post" className="mt-5 inline-flex rounded-full bg-[#20372f] px-5 py-2.5 text-sm font-semibold text-white">Create your first listing</Link>}
            </div>
          ) : (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {filteredListings.map((property) => (
                <motion.article key={property.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-2xl border border-[#e8e7e1] bg-white shadow-[0_5px_20px_rgba(27,39,32,0.04)]">
                  <div className="relative">
                    <img src={property.images?.[0] || "/logo.png"} alt="" className="h-52 w-full bg-[#f0eee8] object-cover" />
                    <span className={`absolute right-3 top-3 rounded-full px-2.5 py-1 text-[11px] font-semibold ${property.verificationStatus === "approved" && property.status === "active" ? "bg-white/95 text-[#376247]" : property.verificationStatus === "rejected" ? "bg-white/95 text-[#8d392c]" : "bg-white/95 text-[#8b5a18]"}`}>
                      {property.verificationStatus === "approved"
                        ? (property.status === "active" ? "Live" : "Paused")
                        : property.verificationStatus === "rejected" ? "Rejected" : "In review"}
                    </span>
                    <span className="absolute bottom-3 right-3 rounded-full bg-black/60 px-2 py-1 text-[10px] text-white">{property.images?.length || 0} photos</span>
                  </div>
                  <div className="p-4">
                    <h3 className="line-clamp-1 font-sans text-sm font-semibold text-[#29352f]">{property.title}</h3>
                    <p className="mt-1 text-xs text-[#758078]">{[property.city, property.propertyType].filter(Boolean).join(" · ") || "Stay"} · Sleeps {property.capacity || 2}</p>
                    {!property.tourismLicenseId && <Link href={`/post?edit=${property.id}#listing-location`} className="mt-2 inline-flex text-xs font-semibold text-[#bd604a] hover:underline">Add tourism registration number</Link>}
                    <p className="mt-3 text-sm font-semibold text-[#29352f]">₹{Number(property.price).toLocaleString("en-IN")} <span className="font-normal text-[#758078]">/ {property.priceBasis || "night"}</span></p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#eeeeea] pt-3">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => openWorkspace("Listing", property.id)} aria-expanded={workspaceOpen && workspacePropertyId === property.id} className="inline-flex items-center gap-1.5 rounded-full border border-[#e6b9a8] bg-white px-3 py-2 text-xs font-semibold text-[#bd604a] transition hover:bg-[#fcf5f1]"><SlidersHorizontal size={13} /> Manage listing</button>
                        <button type="button" onClick={() => openWorkspace("Calendar", property.id)} className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e7e1] px-3 py-2 text-xs font-semibold text-[#34433b] hover:bg-[#f7f5f1]">
                          <CalendarDays size={13} /> Calendar
                        </button>
                        <button type="button" disabled={busyId === property.id || property.verificationStatus !== "approved"} onClick={() => setAvailability(property)} className="rounded-full border border-[#e8e7e1] px-3 py-2 text-xs font-semibold text-[#34433b] hover:bg-[#f7f5f1] disabled:cursor-not-allowed disabled:opacity-50">
                          {property.verificationStatus === "rejected" ? "Rejected" : property.verificationStatus !== "approved" ? "In review" : property.status === "active" ? "Pause" : "Make live"}
                        </button>
                      </div>
                      <button type="button" disabled={busyId === property.id} onClick={() => deleteListing(property)} aria-label={`Delete ${property.title}`} className="flex h-9 w-9 items-center justify-center rounded-full text-[#8d392c] hover:bg-[#fff1ed] disabled:opacity-50"><Trash2 size={15} /></button>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </section>

        {workspaceOpen && (
          <div className="mt-6">
            <section id="host-listing-editor" className="scroll-mt-24">
              <button type="button" onClick={() => setWorkspaceOpen(false)} className="mb-3 rounded-full px-3 py-2 text-xs font-semibold text-[#65716a] hover:bg-[#f7f5f1]">Close listing editor</button>
              <HostListingWorkspace
                listings={listings}
                bookings={hostBookingsOnly}
                fetchWithAuth={fetchWithAuth}
                initialPropertyId={workspacePropertyId || listings[0]?.id}
                onPropertyChange={setWorkspacePropertyId}
                activeTab={workspaceTab}
                onActiveTabChange={setWorkspaceTab}
                onSaved={(saved) => setListings((items) => items.map((item) => item.id === saved.id ? saved : item))}
              />
            </section>
          </div>
        )}

        <section id="host-bookings" className="scroll-mt-24">
          <BookingPanel
            direction="host"
            title="Bookings"
            emptyTitle="No booking requests"
            emptyDetail="Guest requests for your approved nightly stays will appear here."
            sharedData={{
              bookings: hostBookingsOnly,
              loading: hostBookingsLoading,
              error: hostBookingsError,
              refreshing: hostBookingsRefreshing,
              refresh: loadHostBookings,
            }}
          />
        </section>

        <section id="host-payouts" className="mt-10 scroll-mt-24 rounded-2xl border border-[#e8e7e1] bg-white p-5 sm:p-6">
          <HostPayoutSettings />
        </section>

        <section id="host-messages" className="mt-10 scroll-mt-24">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="font-sans text-xl font-semibold text-[#29352f]">Messages</h2>
              <p className="mt-1 text-xs text-[#758078]">Contact details are available for confirmed stays.</p>
            </div>
            <MessageCircle size={19} className="text-[#758078]" />
          </div>
          {confirmedBookings.length ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {confirmedBookings.map((booking) => (
                <article key={booking.id} className="rounded-2xl border border-[#e8e7e1] bg-white p-4">
                  <h3 className="font-sans text-sm font-semibold text-[#29352f]">{booking.guest?.name || "Guest"}</h3>
                  <p className="mt-1 text-xs text-[#758078]">{booking.property?.title || "Stay"} · {booking.check_in} – {booking.check_out}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {booking.guest?.email && <a href={`mailto:${booking.guest.email}?subject=${encodeURIComponent(`Your stay at ${booking.property?.title || "our property"}`)}`} className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e7e1] px-3 py-2 text-xs font-semibold text-[#34433b] hover:bg-[#f7f5f1]"><Mail size={13} /> Email guest</a>}
                    {booking.guest?.phone && <a href={`tel:${booking.guest.phone}`} className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e7e1] px-3 py-2 text-xs font-semibold text-[#34433b] hover:bg-[#f7f5f1]"><MessageCircle size={13} /> Call guest</a>}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-[#d8d5cc] bg-white px-5 py-6 text-sm text-[#758078]">
              Guest contact options will appear here after you confirm a booking. New requests are available under Bookings.
            </div>
          )}
        </section>

        <section className="mt-10">
          <BookingPanel
            direction="guest"
            title="Your trips"
            emptyTitle="No guest bookings"
            emptyDetail="Stays you request as a guest will appear here."
            sharedData={{
              bookings: guestBookingsOnly,
              loading: hostBookingsLoading,
              error: hostBookingsError,
              refreshing: hostBookingsRefreshing,
              refresh: loadHostBookings,
            }}
          />
        </section>
      </section>
    </main>
  );
}
