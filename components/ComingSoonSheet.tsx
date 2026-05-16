"use client";

import { motion, AnimatePresence } from "framer-motion";

interface Props {
  open: boolean;
  tabLabel: string;
  onClose: () => void;
}

/**
 * Bottom sheet for placeholder bottom-nav tab taps. Slides up from the bottom
 * with a Framer Motion spring. Tapping the backdrop or the OK button closes it.
 */
export function ComingSoonSheet({ open, tabLabel, onClose }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            type="button"
            aria-label="बंद करें"
            className="fixed inset-0 z-40 bg-background/60 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="fixed bottom-0 left-1/2 -translate-x-1/2 z-50 w-full max-w-[480px] bg-card border-t border-border rounded-t-3xl px-6 pt-3 pb-8 safe-pb"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
            <div className="flex flex-col items-center text-center gap-2">
              <div className="text-3xl" aria-hidden>
                🚧
              </div>
              <h2 className="text-base font-semibold" lang="hi">
                <span className="text-coral">{tabLabel}</span> सुविधा जल्द आ रही है
              </h2>
              <p className="text-sm text-muted-foreground" lang="hi">
                अभी हम सिर्फ़ <span className="text-foreground/85">होम</span> ट्रेंडिंग फ़ीड दिखा रहे हैं। बाक़ी सेक्शन तैयार हो रहे हैं।
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 w-full rounded-full bg-coral text-coral-foreground px-5 py-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-coral focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                lang="hi"
              >
                ठीक है
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
