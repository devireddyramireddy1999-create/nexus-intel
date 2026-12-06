import { useCallback, useEffect, useMemo, useState } from "react";

/**
 * The order the user chose for a group of cards or sections, saved on this device.
 * Items the user never placed (new symbols from the feed) keep their feed order after the placed ones.
 */

const PREFIX = "nexus-order:v1:";
const CHANGED_EVENT = "nexus-order-changed";

function read(key: string): string[] {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(PREFIX + key) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function write(key: string, ids: string[]) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(ids));
  } catch {
    // Storage blocked: the order lasts for this visit only.
  }
  window.dispatchEvent(new CustomEvent(CHANGED_EVENT, { detail: key }));
}

export function applyOrder(saved: string[], ids: string[]) {
  const known = saved.filter((id) => ids.includes(id));
  return [...known, ...ids.filter((id) => !known.includes(id))];
}

/** Moves one id earlier (-1) or later (+1) in a list; returns the same list at either end. */
export function moveId(ids: string[], id: string, delta: -1 | 1) {
  const from = ids.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Returns `ids` in the user's saved order, and a function to move one of them. */
export function useSavedOrder(key: string, ids: string[]) {
  const [saved, setSaved] = useState<string[]>(() => read(key));

  useEffect(() => {
    const sync = (event: Event) => {
      if (event instanceof CustomEvent && event.detail !== key) return;
      setSaved(read(key));
    };
    window.addEventListener(CHANGED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [key]);

  const idsKey = ids.join("|");
  // idsKey stands in for the array so a new array with the same ids keeps the same order object.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ordered = useMemo(() => applyOrder(saved, ids), [saved, idsKey]);

  const move = useCallback(
    (id: string, delta: -1 | 1) => {
      write(key, moveId(ordered, id, delta));
    },
    [key, ordered],
  );

  return [ordered, move] as const;
}
