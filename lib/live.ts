"use client";

import { useEffect, useEffectEvent } from "react";
import { getBrowserSupabase } from "./supabase";

/** How often to re-read while the realtime connection is not up. */
const FALLBACK_POLL_MS = 4000;

/**
 * Calls `refresh` whenever one of the tables changes in the database, so one
 * phone sees the change another phone made.
 *
 * Supabase realtime is the main path. Until the realtime channel is connected
 * (or if it drops) the data is re-read every few seconds instead, and it is
 * always re-read when the page becomes visible again.
 */
export function useLive(name: string, tables: readonly string[], refresh: () => void) {
  const onChange = useEffectEvent(refresh);
  const tableList = tables.join(",");

  useEffect(() => {
    const supabase = getBrowserSupabase();
    if (!supabase.ok) return;
    const client = supabase.client;

    let debounce: ReturnType<typeof setTimeout> | undefined;
    let poll: ReturnType<typeof setInterval> | undefined;

    const trigger = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => onChange(), 120);
    };
    const startPolling = () => {
      poll ??= setInterval(trigger, FALLBACK_POLL_MS);
    };
    const stopPolling = () => {
      clearInterval(poll);
      poll = undefined;
    };

    let channel = client.channel(`live:${name}`);
    for (const table of tableList.split(",")) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, trigger);
    }
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        stopPolling();
        trigger(); // catch anything that changed while connecting
      } else {
        startPolling();
      }
    });
    startPolling();

    const onVisible = () => {
      if (document.visibilityState === "visible") trigger();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", trigger);
    trigger(); // the page was just shown (first load, or coming back to it)

    return () => {
      clearTimeout(debounce);
      stopPolling();
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", trigger);
      void client.removeChannel(channel);
    };
  }, [name, tableList]);
}
