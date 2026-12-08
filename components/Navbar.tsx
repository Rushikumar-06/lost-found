"use client";
import Link from "next/link";
import { Menu, Search, X } from "lucide-react";
import { useState } from "react";

const LINKS = [
  ["Browse", "/browse"],
  ["Report lost", "/report-lost"],
  ["Report found", "/report-found"],
  ["Dashboard", "/dashboard"],
  ["Admin", "/admin"],
] as const;

export default function Navbar() {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-ink/10 bg-paper/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3" aria-label="Main">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold text-ink" aria-label="Lost and Found Detective home">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink text-paper" aria-hidden="true">
            <Search size={18} strokeWidth={2.5} />
          </span>
          Lost &amp; Found <span className="font-normal text-ink/70">Detective</span>
        </Link>
        <button
          className="grid min-h-[44px] min-w-[44px] place-items-center rounded-xl border border-ink/15 md:hidden"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          {open ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
        </button>
        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <Link href={href} className="block rounded-xl px-3 py-2 text-ink hover:bg-trust-50">{label}</Link>
            </li>
          ))}
        </ul>
      </nav>
      {open && (
        <ul id="mobile-menu" className="space-y-1 border-t border-ink/10 px-4 py-3 md:hidden">
          {LINKS.map(([label, href]) => (
            <li key={href}>
              <Link href={href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-3 text-ink hover:bg-trust-50">{label}</Link>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
