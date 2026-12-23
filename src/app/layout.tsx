import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono, Noto_Sans_JP } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { NotificationProvider } from "@/components/providers/NotificationProvider";
import { IdentityProvider } from "@/components/providers/IdentityProvider";
import { ProfileSetupModal } from "@/components/identity/ProfileSetupModal";
import { InstallPromptBanner } from "@/components/pwa/InstallPromptBanner";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

const notoSansJp = Noto_Sans_JP({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-jp",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Sora (空) — Drop it into the sky. Catch it on any screen.",
  description:
    "Cross-device real-time file transfer and shared cloud lobby with direct WebRTC P2P streaming, resumable R2 vault, and optional Zero-Knowledge E2EE.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#070B14",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="twilight"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} ${notoSansJp.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen antialiased selection:bg-sky-400/30">
        <ThemeProvider>
          <NotificationProvider>
            <IdentityProvider>
              {children}
              <ProfileSetupModal />
              <InstallPromptBanner />
            </IdentityProvider>
          </NotificationProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
