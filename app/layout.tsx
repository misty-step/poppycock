import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@misty-step/manaburn/manaburn.css";
import "@misty-step/manaburn/feedback.css";
import { AppearanceProvider } from "@/components/appearance";
import "./globals.css";
import { Providers } from "./providers";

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
        <script dangerouslySetInnerHTML={{ __html: process.env.MANABURN_THEME_INIT! }} />
      </head>
      <body className="mb-feedback">
        <AppearanceProvider>
          <Providers>{children}</Providers>
        </AppearanceProvider>
      </body>
    </html>
  );
}
