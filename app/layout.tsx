import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@misty-step/manaburn/manaburn.css";
import "@misty-step/manaburn/feedback.css";
import { AppearanceProvider } from "@/components/appearance";
import { TableSound } from "@/components/table-sound";
import "./globals.css";
import { Providers } from "./providers";

// An HTML document fetched just before a rollout may reference a retired
// JS bundle. Only retry a page that has never hydrated. Never interrupt play.
const recoverStartup = `
  setTimeout(function () {
    if (!document.querySelector('[data-waiting-for-app]') || !navigator.onLine) return;
    try {
      const key = 'poppycock:last-boot-retry';
      if (Date.now() - Number(sessionStorage.getItem(key)) < 60000) return;
      sessionStorage.setItem(key, String(Date.now()));
      location.reload();
    } catch {}
  }, 9000);
`;

export const metadata: Metadata = {
  title: "Poppycock — bluff your friends",
  description:
    "Write a believable bluff. Find the truth. A free, untimed party game for 3–12 friends, powered by Parlor.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: recoverStartup }} />
        <script dangerouslySetInnerHTML={{ __html: process.env.MANABURN_THEME_INIT! }} />
      </head>
      <body className="mb-feedback">
        <AppearanceProvider>
          <TableSound />
          <Providers>{children}</Providers>
        </AppearanceProvider>
      </body>
    </html>
  );
}
