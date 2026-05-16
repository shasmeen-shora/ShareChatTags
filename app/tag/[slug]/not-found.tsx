import Link from "next/link";

export default function TagNotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-3 safe-pt safe-pb">
      <div className="text-5xl" aria-hidden>🔍</div>
      <h1 className="text-xl font-semibold" lang="hi">ट्रेंड नहीं मिला</h1>
      <p className="text-sm text-muted-foreground max-w-xs" lang="hi">
        हो सकता है यह ट्रेंड अब टॉप 12 में न हो। होम पर लाइव लिस्ट देखें।
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex items-center rounded-full bg-coral text-coral-foreground px-5 py-2.5 text-sm font-semibold"
        lang="hi"
      >
        ← वापस ट्रेंडिंग पर
      </Link>
    </main>
  );
}
