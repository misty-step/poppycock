import Link from "next/link";
export const metadata = { title: "Privacy — Poppycock" };

export default function Privacy() {
  return (
    <>
      <div className="space-y-3">
        <h1 className="screen-title">Privacy</h1>
        <p className="text-lg">
          You can host or join without an account. Pick a name you’re happy to share with everyone
          at the table.
        </p>
      </div>
      <section>
        <h2 className="section-title">Who sees what?</h2>
        <p>
          Anyone with the room code or invitation can join, even as a spectator. We store names,
          avatars, answers, votes and scores to run the game. Bluffs are anonymous during voting. At
          the reveal, the table can see who wrote each bluff and how everyone voted.
        </p>
      </section>
      <section>
        <h2 className="section-title">On this browser</h2>
        <p>
          Cookies and browser storage help you return to your table and remember your name, theme
          and sound settings. Clearing site data can cost you your place in a game. On a shared
          device, leave the table when you’re done.
        </p>
      </section>
      <section>
        <h2 className="section-title">If you sign in</h2>
        <p>
          We store your email and any name you save to your account. We use a cookie to keep you
          signed in and may record your IP address and browser details to protect your account. If
          you add a passkey, we store its public key and identifying details, not your face or
          fingerprint. Signing in doesn’t link your guest games to your account or move your place
          at the table to another device.
        </p>
      </section>
      <section>
        <h2 className="section-title">Running the game</h2>
        <p>
          Cloudflare hosts Poppycock and handles sign-in emails when accounts are enabled. We use
          Sentry to spot errors without including your answers or votes in error reports. For
          privacy questions, contact <a href="https://mistystep.io">Misty Step</a>.
        </p>
      </section>
      <Link prefetch={false} className="inline-block py-3" href="/terms">
        Terms of play
      </Link>
    </>
  );
}
