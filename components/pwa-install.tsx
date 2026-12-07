"use client";

import { useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export default function PWAInstall() {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));

    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setShowHelp(false);
      setInstallEvent(null);
    };

    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", () => {
        navigator.serviceWorker.register("/sw.js").catch(() => {
          // The website remains usable if offline support is unavailable.
        });
      }, { once: true });
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (installEvent) {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setInstallEvent(null);
      return;
    }
    setShowHelp((value) => !value);
  }

  if (installed) return null;

  return (
    <div style={{ position: "fixed", left: 16, bottom: 16, zIndex: 10000, direction: "rtl", fontFamily: "inherit" }}>
      <button
        type="button"
        onClick={install}
        aria-expanded={showHelp}
        style={{ border: 0, borderRadius: 999, padding: "11px 16px", background: "#247a4b", color: "#fff", fontWeight: 700, boxShadow: "0 4px 18px #0002", cursor: "pointer" }}
      >
        تثبيت تطبيق روضة
      </button>
      {showHelp && (
        <div role="status" style={{ width: 270, marginBottom: 10, padding: 14, borderRadius: 14, background: "#fff", color: "#183326", boxShadow: "0 4px 24px #0003", lineHeight: 1.8, fontSize: 13 }}>
          <strong>طريقة تثبيت روضة</strong>
          {ios ? (
            <p>اضغط زر المشاركة في Safari، ثم اختر «إضافة إلى الشاشة الرئيسية»، وبعدها اضغط «إضافة».</p>
          ) : (
            <p>افتح قائمة المتصفح (⋮ أو ⋯)، ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». إذا لم يظهر الخيار، حدّث الصفحة وجرب Chrome أو Edge.</p>
          )}
          <button type="button" onClick={() => setShowHelp(false)} style={{ border: 0, background: "transparent", color: "#247a4b", fontWeight: 700, cursor: "pointer" }}>إغلاق</button>
        </div>
      )}
    </div>
  );
}
