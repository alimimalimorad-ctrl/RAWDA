import type { Metadata, Viewport } from "next";
import "./globals.css";
import PWAInstall from "@/components/pwa-install";

export const metadata: Metadata = {
  title: "روضة | RAWDA",
  description: "منصة روضة لإدارة الحضانات والتعليم المبكر",
  applicationName: "روضة",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "روضة",
    statusBarStyle: "default",
  },
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#247a4b",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}<PWAInstall /></body>
    </html>
  );
}
