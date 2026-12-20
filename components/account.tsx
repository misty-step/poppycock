"use client";
import { useEffect, useRef, useState } from "react";
import { KeyRound, Mail } from "lucide-react";
import { normalizeDisplayName } from "@parlor/core";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";

type Props = { name: string; onName: (name: string) => void };
type User = { email: string; name: string };

export function Account({ name, onName }: Props) {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  // Closing the dialog abandons a pending action (e.g. a passkey prompt the
  // player walked away from), so nothing stays locked on "One moment…".
  const attempt = useRef(0);

  useEffect(() => {
    const abort = new AbortController();
    const options = { signal: abort.signal };
    void fetch("/api/auth/status", options)
      .then((r) => r.json())
      .then(async (status) => {
        if (!status.enabled) return;
        setEnabled(true);
        const session = await fetch("/api/auth/get-session", options).then((r) => r.json());
        if (!abort.signal.aborted) setUser(session?.user ?? null);
      })
      .catch(() => {
        /* Guest play is independent of account services. */
      });
    return () => abort.abort();
  }, []);

  async function run(
    action: (client: typeof import("./auth-client").client) => Promise<{ error: unknown }>,
    failure: string,
    success: string,
  ) {
    if (busy) return;
    const current = ++attempt.current;
    const stale = () => current !== attempt.current;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { client } = await import("./auth-client");
      const result = await action(client);
      if (stale()) return;
      if (result.error) throw new Error();
      const session = await client.getSession();
      if (stale()) return;
      if (session.error) throw new Error();
      setUser(session.data?.user ?? null);
      setMessage(success);
      if (session.data) {
        setSent(false);
        setEmail("");
        setCode("");
      }
    } catch {
      if (!stale()) setError(failure);
    } finally {
      if (!stale()) setBusy(false);
    }
  }

  return (
    <div className="mt-2 flex min-h-11 items-center justify-center gap-1 text-sm text-muted-foreground">
      {user ? "Signed in" : "No account needed."}
      {enabled && (
        <Dialog
          open={open}
          onOpenChange={(value) => {
            if (!value) {
              attempt.current++;
              setBusy(false);
            }
            setOpen(value);
            setMessage("");
            setError("");
          }}
        >
          <DialogTrigger render={<Button variant="link" size="sm" />}>
            {user ? "My account" : "Sign in"}
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{user ? "My account" : "Sign in"}</DialogTitle>
              <DialogDescription>
                Save a nickname for next time. Your seat stays in this browser, even if you sign
                out.
              </DialogDescription>
            </DialogHeader>
            {user ? (
              <>
                <p className="break-all">{user.email}</p>
                {user.name && user.name !== name && (
                  <Button
                    onClick={() => {
                      onName(user.name);
                      setOpen(false);
                    }}
                  >
                    Use {user.name}
                  </Button>
                )}
                {normalizeDisplayName(name).ok && name.trim() !== user.name && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      run(
                        (c) => c.updateUser({ name: name.trim() }),
                        "Couldn’t save your nickname.",
                        "Nickname saved.",
                      )
                    }
                  >
                    Save “{name.trim()}”
                  </Button>
                )}
                {!name && !user.name && (
                  <p>Enter a nickname on the table card, then return here to save it.</p>
                )}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(
                      (c) => c.passkey.addPasskey(),
                      "Passkey wasn’t added. Try again on a supported device.",
                      "Passkey added. You can use it next time.",
                    )
                  }
                >
                  <KeyRound />
                  Add passkey
                </Button>
                <Button
                  variant="link"
                  disabled={busy}
                  onClick={() =>
                    run((c) => c.signOut(), "Couldn’t sign out. Try again.", "Signed out.")
                  }
                >
                  Sign out
                </Button>
              </>
            ) : (
              <>
                <form
                  className="grid gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (sent)
                      void run(
                        (c) => c.signIn.emailOtp({ email, otp: code }),
                        "Check the code or request a new one.",
                        "Signed in.",
                      );
                    else
                      void run(
                        async (c) => {
                          const result = await c.emailOtp.sendVerificationOtp({
                            email,
                            type: "sign-in",
                          });
                          if (!result.error) setSent(true);
                          return result;
                        },
                        "Couldn’t send a code. Try again in a minute.",
                        "",
                      );
                  }}
                >
                  {sent ? (
                    <>
                      <p className="break-words">
                        Check {email} for a six-digit code. It expires in five minutes.
                      </p>
                      <label htmlFor="account-code">Sign-in code</label>
                      <Input
                        required
                        id="account-code"
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                      />
                      <Button type="submit" disabled={busy}>
                        Sign in
                      </Button>
                      <Button
                        type="button"
                        variant="link"
                        disabled={busy}
                        onClick={() => {
                          setSent(false);
                          setCode("");
                          setError("");
                        }}
                      >
                        Change email or request a new code
                      </Button>
                    </>
                  ) : (
                    <>
                      <label htmlFor="account-email">Email address</label>
                      <Input
                        required
                        id="account-email"
                        type="email"
                        autoComplete="email"
                        readOnly={busy}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <Button type="submit" disabled={busy}>
                        <Mail />
                        Email me a code
                      </Button>
                    </>
                  )}
                </form>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    run(
                      (c) => c.signIn.passkey(),
                      "Passkey sign-in didn’t finish. Try email instead.",
                      "Signed in.",
                    )
                  }
                >
                  <KeyRound />
                  Use a passkey
                </Button>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            {(message || busy) && <p role="status">{busy ? "One moment…" : message}</p>}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
