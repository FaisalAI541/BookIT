"use client";

import { useMemo, useState, useSyncExternalStore } from "react";

const key = "bookit.savedShows";
function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener(key, update);
  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener(key, update);
  };
}

function read() {
  try {
    return localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

export function useSavedShows() {
  const raw = useSyncExternalStore(subscribe, read, () => "");
  return useMemo(() => {
    try {
      const ids = JSON.parse(raw || "[]");
      return new Set<number>(Array.isArray(ids) ? ids.filter(Number.isSafeInteger) : []);
    } catch {
      return new Set<number>();
    }
  }, [raw]);
}

export function SaveButton({ id, title }: { id: number; title: string }) {
  const saved = useSavedShows();
  const active = saved.has(id);
  const [failed, setFailed] = useState(false);

  function toggle() {
    const next = new Set(saved);
    if (active) next.delete(id);
    else next.add(id);
    try {
      localStorage.setItem(key, JSON.stringify([...next]));
      window.dispatchEvent(new Event(key));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="absolute right-2 top-2">
      <button
        aria-label={`Save ${title}`}
        aria-pressed={active}
        onClick={toggle}
        title={active ? "Remove from saved shows" : "Save on this browser"}
        className="ml-auto grid size-10 place-items-center rounded-full bg-black/65 text-white backdrop-blur-sm hover:bg-black aria-pressed:bg-rose-600"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill={active ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M12 21 3.6 12.5C-2 6.5 6 0 12 6c6-6 14 .5 8.4 6.5Z" />
        </svg>
      </button>
      {failed && (
        <p role="alert" className="rounded bg-black p-2 text-xs text-white">
          Storage unavailable
        </p>
      )}
    </div>
  );
}
