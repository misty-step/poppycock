"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useMutation } from "convex/react";
import { normalizeDisplayName, ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from "@parlor/core";
import { ArrowRight, Plus, LogIn, Users, Layers3, Smartphone } from "lucide-react";
import { Trailer } from "./trailer";
import { Account } from "./account";
import { sound } from "./table-sound";

import { BusyIcon, ErrorNotice } from "@/components/game-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import dealer from "@/public/brand/dealer.webp";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { gameError, gameErrorCode } from "@/lib/game-error";

const nameInstruction = "Enter a name between 1 and 24 characters.";
const codeInstruction = "Enter the four-character room code from your host.";

export function Entrance({
  token,
  initialCode,
  enter,
}: {
  token: string;
  initialCode: string;
  enter: (id: Id<"rooms">) => void;
}) {
  const create = useMutation(api.rooms.createRoom);
  const join = useMutation(api.rooms.joinRoom);
  const [name, setName] = useState("");
  const [code, setCode] = useState(() =>
    initialCode.toUpperCase().replace(/\s/g, "").slice(0, ROOM_CODE_LENGTH),
  );
  const [mode, setMode] = useState<"create" | "join">(initialCode ? "join" : "create");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  const [codeError, setCodeError] = useState("");
  const pending = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const directJoin = Boolean(initialCode) && mode === "join";
  const actionLabel = mode === "create" ? "Create table" : "Join table";

  useEffect(() => {
    try {
      const savedName = window.localStorage.getItem("poppycock:name");
      if (savedName) setName((current) => current || savedName);
    } catch {
      // Remembering a nickname is optional when browser storage is unavailable.
    }
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;

    setError("");
    setNameError("");
    setCodeError("");
    nameInput.current?.setCustomValidity(normalizeDisplayName(name).ok ? "" : nameInstruction);
    codeInput.current?.setCustomValidity("");
    if (!event.currentTarget.reportValidity()) return;

    pending.current = true;
    setBusy(true);
    try {
      window.localStorage.setItem("poppycock:name", name.trim());
    } catch {
      // A blocked preference store must not prevent creating or joining a table.
    }

    try {
      if (mode === "create") {
        const result = await create({ displayName: name, guestToken: token });
        enter(result.roomId);
      } else {
        const result = await join({ displayName: name, code, guestToken: token });
        if (!result.ok) throw { data: { code: result.code } };
        enter(result.roomId);
      }
    } catch (cause) {
      const message = gameError(cause);
      const failure = gameErrorCode(cause);
      if (failure === "INVALID_DISPLAY_NAME") {
        setNameError(message);
        nameInput.current?.focus();
      } else if (
        mode === "join" &&
        (failure === "INVALID_ROOM_CODE" ||
          failure === "ROOM_NOT_OPEN" ||
          failure === "ROOM_NOT_FOUND")
      ) {
        setCodeError(message);
        codeInput.current?.focus();
      } else {
        setError(message);
      }
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const form = (
    <form
      noValidate
      onSubmit={submit}
      aria-label={actionLabel}
      aria-busy={busy}
      aria-describedby={error ? "entrance-error" : undefined}
      className="grid min-w-0 gap-5"
    >
      <div className="grid min-w-0 gap-2">
        <label htmlFor="name" className="text-base font-bold">
          Your name
        </label>
        <Input
          ref={nameInput}
          id="name"
          name="displayName"
          placeholder="Enter a nickname"
          autoComplete="nickname"
          value={name}
          required
          readOnly={busy}
          aria-invalid={Boolean(nameError)}
          aria-describedby={`name-help${nameError ? " name-error" : ""}`}
          onChange={(event) => {
            event.currentTarget.setCustomValidity("");
            setName(event.currentTarget.value);
            setNameError("");
            setError("");
          }}
          onInvalid={(event) => setNameError(event.currentTarget.validationMessage)}
        />
        <p id="name-help" className="text-sm text-muted-foreground">
          Your friends will see this name.
        </p>
        {nameError && <ErrorNotice id="name-error" message={nameError} />}
      </div>

      {mode === "join" && (
        <div className="grid min-w-0 gap-2">
          <label htmlFor="code" className="text-base font-bold">
            Room code
          </label>
          <Input
            ref={codeInput}
            id="code"
            name="roomCode"
            placeholder="ABCD"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            value={code}
            required
            minLength={ROOM_CODE_LENGTH}
            maxLength={ROOM_CODE_LENGTH}
            pattern={`[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}`}
            readOnly={busy}
            aria-invalid={Boolean(codeError)}
            aria-describedby={`code-help${codeError ? " code-error" : ""}`}
            onChange={(event) => {
              event.currentTarget.setCustomValidity("");
              setCode(
                event.currentTarget.value
                  .toUpperCase()
                  .replace(/\s/g, "")
                  .slice(0, ROOM_CODE_LENGTH),
              );
              setCodeError("");
              setError("");
            }}
            onInvalid={(event) => {
              event.currentTarget.setCustomValidity(codeInstruction);
              setCodeError(codeInstruction);
            }}
          />
          <p id="code-help" className="text-sm text-muted-foreground">
            The four-character code on your host’s screen.
          </p>
          {codeError && <ErrorNotice id="code-error" message={codeError} />}
        </div>
      )}

      {error && <ErrorNotice id="entrance-error" message={error} />}
      <Button type="submit" disabled={busy} aria-busy={busy} className="w-full">
        {busy && <BusyIcon />}
        {actionLabel} <ArrowRight aria-hidden="true" />
      </Button>
      <span className="sr-only" role="status">
        {busy ? (mode === "create" ? "Creating table." : "Joining table.") : ""}
      </span>
    </form>
  );

  return (
    <section
      aria-labelledby="entrance-title"
      className={directJoin ? "direct-invite" : "entrance-layout"}
    >
      {!directJoin && (
        <div className="entrance-intro">
          <div className="cover-art">
            <div className="print-field" aria-hidden="true" />
            <img
              src={dealer.src}
              alt=""
              width="1000"
              height="744"
              fetchPriority="high"
              draggable={false}
            />
            <Trailer />
          </div>
          <h1 id="entrance-title" className="entrance-title">
            Poppy<em>cock</em>
          </h1>
          <p>
            Write a bluff. Vote for the truth. <strong>Fool your friends.</strong>
          </p>
          <ul className="party-details" aria-label="Game details">
            <li>
              <Users />
              3–12 players
            </li>
            <li>
              <Layers3 />6 rounds
            </li>
            <li>
              <Smartphone />1 phone each
            </li>
          </ul>
        </div>
      )}

      <div className="card-stack">
        <div className="entrance-panel">
          <div className="ticket-head">
            <span className="hand" aria-hidden="true" data-mode={mode}>
              <i />
              <i />
              <i>♦</i>
            </span>
            {directJoin ? (
              <h1 id="entrance-title" className="section-title">
                You’re invited.
              </h1>
            ) : (
              <h2 className="section-title">Take a seat</h2>
            )}
          </div>
          <Tabs
            value={mode}
            onValueChange={(value) => {
              if (pending.current || value === mode || (value !== "create" && value !== "join"))
                return;
              sound("turn");
              setMode(value);
              setError("");
              setNameError("");
              setCodeError("");
              nameInput.current?.setCustomValidity("");
              codeInput.current?.setCustomValidity("");
            }}
          >
            <TabsList aria-label="Choose how to play" className="w-full">
              <TabsTrigger value="create" disabled={busy}>
                <Plus aria-hidden="true" /> Create table
              </TabsTrigger>
              <TabsTrigger value="join" disabled={busy}>
                <LogIn aria-hidden="true" /> Join table
              </TabsTrigger>
            </TabsList>
            <TabsContent value="create" className="mt-4">
              {mode === "create" && form}
            </TabsContent>
            <TabsContent value="join" className="mt-4">
              {mode === "join" && form}
            </TabsContent>
          </Tabs>
          <Account name={name} onName={setName} />
        </div>
      </div>
    </section>
  );
}
