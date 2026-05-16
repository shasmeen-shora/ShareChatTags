"use client";

import { useEffect } from "react";

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: Props) {
  useEffect(() => {
    console.error("[app/error]", error);
  }, [error]);
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-3 safe-pt safe-pb">
      <div className="text-5xl" aria-hidden>⚠️</div>
      <h1 className="text-xl font-semibold" lang="hi">कुछ गड़बड़ हुई</h1>
      <p className="text-sm text-muted-foreground max-w-xs" lang="hi">
        ट्रेंड्स लोड करने में समस्या आ रही है। कुछ देर बाद पुनः प्रयास करें।
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-2 inline-flex items-center rounded-full bg-coral text-coral-foreground px-5 py-2.5 text-sm font-semibold"
        lang="hi"
      >
        फिर से कोशिश करें
      </button>
      {error.digest && (
        <p className="mt-2 text-[10px] text-muted-foreground/60 font-mono">
          ref: {error.digest}
        </p>
      )}
    </main>
  );
}
