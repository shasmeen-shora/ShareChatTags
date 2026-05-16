import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Devanagari } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const devanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ट्रेंडिंग — ShareChat",
  description: "भारत में अभी क्या ट्रेंड हो रहा है — एक मिनट में।",
  applicationName: "ShareChat Trending",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#FFFFFF",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="hi"
      className={`${inter.variable} ${devanagari.variable}`}
    >
      <body className="h-dvh overflow-hidden bg-secondary text-foreground antialiased">
        {/* Phone-frame container: fixed 100dvh, internal flex column.
            Only the middle <main> scrolls; AppBar + BottomNav stay locked. */}
        <div className="mx-auto w-full max-w-[480px] h-dvh flex flex-col overflow-hidden bg-background shadow-[0_0_0_1px_rgba(0,0,0,0.04),0_20px_50px_-20px_rgba(0,0,0,0.18)] relative">
          {children}
        </div>
      </body>
    </html>
  );
}
