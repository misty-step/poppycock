import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import release from "../.release-please-manifest.json";

/** Only the cover gets the full illustration. Leave room at the table for play. */
export function ClosingScene() {
  return (
    <footer className="closing-scene">
      <div className="last-deal">
        <img
          src="/brand/after-hours.webp"
          width="2022"
          height="778"
          alt=""
          loading="lazy"
          decoding="async"
        />
        <p>
          “You believed <em>that?”</em>
        </p>
      </div>
      <div className="imprint">
        <div className="colophon">
          <strong>Poppycock</strong>
          <span>3–12 players · 6 rounds · 1 phone each</span>
        </div>
        <nav aria-label="Game credits">
          <a
            className="studio"
            href="https://mistystep.io"
            target="_blank"
            rel="noopener noreferrer"
          >
            Misty Step
            <ArrowUpRight aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <a href="https://parlor.mistystep.io" target="_blank" rel="noopener noreferrer">
            Built with Parlor
            <ArrowUpRight aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <Link prefetch={false} href="/changelog">
            Changelog <span className="edition">v{release["."]}</span>
          </Link>
          <Link prefetch={false} href="/privacy">
            Privacy
          </Link>
          <Link prefetch={false} href="/terms">
            Terms
          </Link>
        </nav>
      </div>
    </footer>
  );
}
