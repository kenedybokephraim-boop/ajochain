import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AjoChain — Trustless Ajo Savings Circles on Stellar",
  description:
    "Rotating savings circles powered by Soroban smart contracts, Passkey wallets, and a WhatsApp AI Treasurer.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/90 backdrop-blur">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-stone-900">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-700 text-sm font-bold text-white">
                AC
              </span>
              <span className="text-lg">AjoChain</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                Testnet
              </span>
            </Link>
            <nav className="flex items-center gap-3 text-sm font-medium">
              <Link
                href="/"
                className="hidden rounded-lg px-3 py-1.5 text-stone-600 hover:bg-stone-100 hover:text-stone-900 sm:inline-flex"
              >
                Dashboard
              </Link>
              <Link
                href="/create"
                className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-700 px-3.5 py-1.5 text-white hover:bg-emerald-800"
              >
                + New Circle
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
