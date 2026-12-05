"use client";

import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";

const letters = "Mehmaan".split("");

export default function LoadingScreen({ onDone, minDuration = 3000 }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setVisible(false);
      onDone && onDone();
    }, minDuration);
    return () => clearTimeout(t);
  }, [minDuration, onDone]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-[999] flex flex-col items-center justify-center bg-ink"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.6, ease: "easeInOut" } }}
        >
          <div className="absolute inset-0 bg-grain bg-[length:22px_22px]" />

          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-[calc(50%-92px)] z-10 h-16 overflow-hidden">
            <motion.div
              initial={{ x: "-110px", opacity: 0, rotate: -8, scale: 0.72 }}
              animate={{
                x: ["-110px", "-88px", "calc(100vw + 110px)"],
                opacity: [0, 1, 1, 0],
                rotate: [-8, 0, 0, 4],
                scale: [0.72, 1.08, 1.08],
              }}
              transition={{
                duration: 2.25,
                delay: 0.15,
                x: { duration: 2.25, times: [0, 0.38, 1], ease: ["easeOut", "easeIn"] },
                opacity: { duration: 2.25, times: [0, 0.12, 0.84, 1], ease: "linear" },
                rotate: { duration: 2.25, times: [0, 0.18, 0.9, 1], ease: "easeInOut" },
                scale: { duration: 0.45, ease: "easeOut" },
              }}
              className="absolute top-0"
            >
              <img src="/loading-trolley.png" alt="" className="h-14 w-[68px] object-contain" />
            </motion.div>
          </div>

          <div className="relative z-10 flex text-4xl md:text-5xl font-display font-800 tracking-tight">
            {letters.map((l, i) => (
              <motion.span
                key={i}
                className="text-cream inline-block"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + i * 0.05, duration: 0.4, ease: "easeOut" }}
              >
                {l}
              </motion.span>
            ))}
            <motion.span
              className="font-script text-gold ml-2 text-4xl md:text-5xl"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7, duration: 0.5, ease: "easeOut" }}
            >
              Easy
            </motion.span>
          </div>

          <motion.p
            className="relative z-10 mt-3 text-sm tracking-[0.3em] uppercase text-cream/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7, duration: 0.5 }}
          >
            Your next address, boarding now
          </motion.p>

          <motion.div
            className="relative z-10 mt-8 h-[2px] w-40 bg-ink-line overflow-hidden rounded-full"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
          >
            <motion.div
              className="h-full bg-gold"
              initial={{ x: "-100%" }}
              animate={{ x: "100%" }}
              transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut", delay: 0.2 }}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
