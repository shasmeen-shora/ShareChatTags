import Link from "next/link";

export default function GlobalNotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-3">
      <div className="text-5xl" aria-hidden>🧭</div>
      <h1 className="text-xl font-semibold" lang="hi">पेज नहीं मिला</h1>
      <p className="text-sm text-muted-foreground max-w-xs" lang="hi">
        जिस लिंक पर आप जाना चाहते थे वह अब उपलब्ध नहीं है।
      </p>
      <Link
        href="/"
        className="mt-2 inline-flex items-center rounded-full bg-coral text-coral-foreground px-5 py-2.5 text-sm font-semibold"
        lang="hi"
      >
        ट्रेंडिंग होम पर जाएँ
      </Link>
    </main>
  );
}
