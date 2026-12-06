"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

export default function LoadingScreen({ onDone, minDuration = 1000 }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, minDuration);
    return () => clearTimeout(timer);
  }, [minDuration, onDone]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-[999] flex items-center justify-center overflow-hidden bg-[#14251f]"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: "easeInOut" } }}
        >
          <div aria-hidden="true" className="absolute inset-0 bg-grain bg-[length:22px_22px]" />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(197,168,103,0.12),transparent_58%)]"
          />
          <div className="relative z-10 flex flex-col items-center px-6 text-center">
            <img
              src="/logo%20without%20bg.png"
              alt="Mehmaan Easy"
              className="h-52 w-52 object-contain drop-shadow-[0_12px_36px_rgba(0,0,0,0.28)] sm:h-60 sm:w-60 md:h-64 md:w-64"
            />
            <p className="mt-4 text-[10px] font-medium uppercase tracking-[0.32em] text-cream/55 sm:text-xs">
              Stay better. Book easier.
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
