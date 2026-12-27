import Link from "next/link";
import type { ReactNode } from "react";
import { ThemeButton } from "@/components/appearance";
import { Brand } from "@/components/game-ui";
import { SoundButton } from "@/components/table-sound";

export default function PolicyLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <header className="site-header">
        <Link prefetch={false} href="/" aria-label="Poppycock">
          <Brand />
        </Link>
        <nav className="header-tools" aria-label="Game controls">
          <Link prefetch={false} className="mr-3 underline" href="/">
            Back to game
          </Link>
          <SoundButton />
          <ThemeButton />
        </nav>
      </header>
      <main className="mx-auto max-w-2xl space-y-8 py-8 leading-relaxed sm:py-12 [&_a]:underline [&_h2]:mb-2">
        {children}
      </main>
    </div>
  );
}
