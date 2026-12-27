import Link from "next/link";
export const metadata = { title: "Terms of play — Poppycock" };

export default function Terms() {
  return (
    <>
      <div className="space-y-3">
        <h1 className="screen-title">Terms of play</h1>
        <p className="text-lg">
          Poppycock is a free game by Misty Step. You don’t need an account to play. By hosting or
          joining a table, you agree to these rules.
        </p>
      </div>
      <section>
        <h2 className="section-title">Respect the table</h2>
        <p>
          Only join tables you’re invited to. Don’t harass people, share someone else’s private
          information or post illegal content. Don’t interfere with other games or try to bypass the
          game’s controls.
        </p>
      </section>
      <section>
        <h2 className="section-title">Your bluffs</h2>
        <p>
          You’re responsible for what you write. You keep any rights you have in your answers and
          let us store and show them to the table to run the game. Other players write their own
          answers. We don’t review them before you see them.
        </p>
      </section>
      <section>
        <h2 className="section-title">If play is interrupted</h2>
        <p>
          We can’t guarantee an uninterrupted game or recover every lost answer or score. If you
          lose your connection, try reopening the game in the same browser. For questions about
          these terms, contact <a href="https://mistystep.io">Misty Step</a>.
        </p>
      </section>
      <Link prefetch={false} className="inline-block py-3" href="/privacy">
        Privacy
      </Link>
    </>
  );
}
