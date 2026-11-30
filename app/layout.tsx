import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  Noto_Sans,
  Noto_Sans_Devanagari,
  Noto_Sans_Kannada,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
} from "next/font/google";

import { CartProvider } from "@/components/CartProvider";
import { Footer } from "@/components/Footer";
import { Navbar, type NavbarAuthUser } from "@/components/Navbar";
import { LanguageProvider } from "@/lib/i18n";
import { getCurrentAuth } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/env";

import "./globals.css";

const notoSans = Noto_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-noto-sans",
  fallback: ["system-ui", "sans-serif"],
});

const notoTelugu = Noto_Sans_Telugu({
  subsets: ["telugu"],
  display: "swap",
  variable: "--font-noto-telugu",
  fallback: ["sans-serif"],
});

const notoTamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  display: "swap",
  variable: "--font-noto-tamil",
  fallback: ["sans-serif"],
});

const notoKannada = Noto_Sans_Kannada({
  subsets: ["kannada"],
  display: "swap",
  variable: "--font-noto-kannada",
  fallback: ["sans-serif"],
});

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  display: "swap",
  variable: "--font-noto-devanagari",
  fallback: ["sans-serif"],
});

export const metadata: Metadata = {
  title: "VoiceWeave — Multilingual, voice-first handloom marketplace",
  description:
    "Discover handmade handlooms from weavers across India. Talk in Telugu, Tamil, Kannada, English or Hindi. Custom pieces, no language barrier.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const supabaseConfigured = isSupabaseConfigured();
  let authUser: NavbarAuthUser | null = null;
  if (supabaseConfigured) {
    try {
      const auth = await getCurrentAuth();
      if (auth) {
        authUser = {
          role: auth.profile?.role ?? "customer",
          displayName: auth.profile?.full_name ?? auth.user.email ?? null,
        };
      }
    } catch {
      authUser = null;
    }
  }

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={[
        notoSans.variable,
        notoTelugu.variable,
        notoTamil.variable,
        notoKannada.variable,
        notoDevanagari.variable,
      ].join(" ")}
    >
      <body className="min-h-screen bg-warm-white text-charcoal antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-burgundy focus:px-4 focus:py-2 focus:text-warm-white"
        >
          Skip to content
        </a>
        <LanguageProvider>
          <CartProvider>
            <Navbar authUser={authUser} />
            <main id="main" className="min-h-[60vh]">
              {children}
            </main>
            <Footer configured={supabaseConfigured} />
          </CartProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
