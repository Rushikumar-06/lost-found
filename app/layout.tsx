import type { Metadata } from "next";
import { Inter, Sora } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import Toast from "@/components/Toast";

const inter = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });
const sora = Sora({ subsets: ["latin"], variable: "--font-display", display: "swap" });

function appOrigin(): URL | undefined {
  const raw = (process.env.APP_ORIGIN ?? "").trim().replace(/\/$/, "");
  if (!raw) return undefined; // same-origin deploy: relative URLs everywhere, no origin needed
  try {
    return new URL(raw);
  } catch {
    return undefined; // invalid APP_ORIGIN fails open to relative URLs, never to a broken build
  }
}

export const metadata: Metadata = {
  metadataBase: appOrigin(),
  title: "Lost & Found Detective",
  description: "Campus lost-and-found with AI match scoring, ownership quizzes, and claim tracking.",
  keywords: ["lost and found", "campus", "AI matching", "ownership verification"],
  openGraph: {
    title: "Lost & Found Detective",
    description: "Report, match, verify, return — campus lost-and-found with AI scoring.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable}`}>
      <body className="min-h-screen">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-white focus:px-4 focus:py-2 focus:text-ink">
          Skip to content
        </a>
        <Navbar />
        <main id="main" className="mx-auto max-w-6xl px-4 pb-16 pt-6">{children}</main>
        <Toast />
        <footer className="border-t border-ink/10 py-6 text-center text-sm text-ink/70">
          Lost &amp; Found Detective — report, match, verify, return.
        </footer>
      </body>
    </html>
  );
}
