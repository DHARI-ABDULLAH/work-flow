"use client";

import { useState, useTransition } from "react";
import { resetDemo } from "@/app/actions";
import { Card } from "@/components/Card";

type Message = { ok: boolean; text: string };

/**
 * Puts the demo data back to its starting state. A quiet link at first; the
 * button that actually resets only appears after a confirmation question.
 */
export function ResetDemo() {
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [pending, startTransition] = useTransition();

  function reset() {
    startTransition(async () => {
      const result = await resetDemo();
      setConfirming(false);
      setMessage(
        result.ok
          ? { ok: true, text: "Demo data is back to its starting state." }
          : { ok: false, text: result.message },
      );
    });
  }

  if (confirming) {
    return (
      <Card>
        <p className="text-base font-medium text-navy">Reset demo data?</p>
        <p className="mt-1 text-sm text-muted">
          All requests, history, stock and equipment go back to the starting state. Anything changed in
          the app is lost.
        </p>
        <div className="mt-4 flex flex-col gap-1">
          <button
            type="button"
            onClick={reset}
            disabled={pending}
            className="min-h-12 w-full rounded-xl bg-teal px-4 text-base font-medium text-white transition-opacity hover:opacity-90 active:opacity-90 disabled:opacity-50"
          >
            {pending ? "Resetting..." : "Reset demo"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={pending}
            className="flex min-h-11 items-center justify-center text-sm text-muted transition-colors hover:text-navy active:text-navy disabled:opacity-50"
          >
            Keep current data
          </button>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {message ? (
        <p
          role={message.ok ? "status" : "alert"}
          className={`mb-1 text-center text-sm ${message.ok ? "text-done-fg" : "text-cancelled-fg"}`}
        >
          {message.text}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => {
          setMessage(null);
          setConfirming(true);
        }}
        className="flex min-h-11 items-center px-3 text-sm text-muted underline underline-offset-4 transition-colors hover:text-navy active:text-navy"
      >
        Reset demo data
      </button>
    </div>
  );
}
