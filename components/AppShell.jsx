"use client";

import { useState } from "react";
import LoadingScreen from "@/components/LoadingScreen";
import SupabaseSetupNotice from "@/components/SupabaseSetupNotice";
import { isSupabaseConfigured } from "@/lib/supabase";
import Footer from "@/components/Footer";
import { useEffect } from "react";
import Lenis from "lenis";
import { usePathname } from "next/navigation";

export default function AppShell({ children }) {
  const [ready, setReady] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (ready) {
      const lenis = new Lenis({
        duration: 1.2,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });

      let rafId;
      function raf(time) {
        lenis.raf(time);
        rafId = requestAnimationFrame(raf);
      }

      rafId = requestAnimationFrame(raf);

      return () => {
        cancelAnimationFrame(rafId);
        lenis.destroy();
      };
    }
  }, [ready]);

  if (!isSupabaseConfigured) {
    return <SupabaseSetupNotice />;
  }

  const showFooter = pathname !== "/dashboard" && pathname !== "/post" && pathname !== "/admin";

  return (
    <>
      <LoadingScreen onDone={() => setReady(true)} />
      <div style={{ opacity: ready ? 1 : 0, transition: "opacity 0.4s ease" }} className="flex flex-col min-h-screen">
        <div className="flex-grow">{children}</div>
        {showFooter && <Footer />}
      </div>
    </>
  );
}
