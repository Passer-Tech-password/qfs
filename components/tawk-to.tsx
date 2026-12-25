"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { resolveTawkPage } from "@/lib/tawk-pages";

/**
 * Loads the Tawk.to live-chat widget on the bottom-right of every page and
 * reports the visitor's current page to the operator.
 *
 * The property and widget IDs are read from the environment so no
 * account-specific values are committed to the repository:
 *   NEXT_PUBLIC_TAWKTO_PROPERTY_ID
 *   NEXT_PUBLIC_TAWKTO_WIDGET_ID   (optional, defaults to "default")
 *
 * When the property ID is missing the widget is skipped entirely, so the
 * site still builds and runs without Tawk.to configured.
 *
 * Navigation tracking
 * -------------------
 * Tawk.to reads `document.title` when it records a navigation, but this app is
 * a single-page App Router application whose client pages cannot export
 * metadata, so the title never changed and every recorded navigation read the
 * same site title. To fix that we:
 *   1. Sync `document.title` to the real page on every route change.
 *   2. Push the page name/title/URL/time/previous page with the official
 *      `Tawk_API.setAttributes()` (persistent, shown in the operator's visitor
 *      details) and `Tawk_API.addEvent()` (appended to the visitor's activity).
 *
 * Only route-derived values are sent. Query strings and hashes are stripped so
 * tokens, verification codes, and other sensitive URL data never reach Tawk.to.
 */

type TawkAttributes = Record<string, string>;

type TawkApi = {
  setAttributes?: (attributes: TawkAttributes, callback?: () => void) => void;
  addEvent?: (
    event: string,
    metadata: TawkAttributes,
    callback?: () => void,
  ) => void;
};

/**
 * Module-level memory. It survives React remounts and StrictMode double-effect
 * runs, which is what keeps us from re-sending the same page or registering
 * duplicate listeners when the component re-renders.
 */
let lastTrackedPath: string | null = null;
let previousPath: string | null = null;
let pendingAttributes: TawkAttributes | null = null;
let eventQueue: Array<{ name: string; meta: TawkAttributes }> = [];
let flushTimer: ReturnType<typeof setInterval> | null = null;

function getTawkApi(): TawkApi | null {
  if (typeof window === "undefined") return null;

  const api = (window as unknown as { Tawk_API?: TawkApi }).Tawk_API;

  if (api && (typeof api.setAttributes === "function" || typeof api.addEvent === "function")) {
    return api;
  }

  return null;
}

/** Pushes any queued page context to Tawk.to. Returns true once the API is live. */
function flushPending(): boolean {
  const api = getTawkApi();

  if (!api) return false;

  if (pendingAttributes && api.setAttributes) {
    api.setAttributes(pendingAttributes);
    pendingAttributes = null;
  }

  if (api.addEvent) {
    while (eventQueue.length > 0) {
      const next = eventQueue.shift()!;
      api.addEvent(next.name, next.meta);
    }
  } else {
    // The event API is unavailable; drop the queue so it cannot grow unbounded.
    eventQueue = [];
  }

  return true;
}

/**
 * Retries the flush until the widget script has loaded and everything is sent.
 * The timer is deliberately bounded and self-clearing so it can never loop
 * forever or leave a stray interval behind.
 */
function ensureFlusher(): void {
  if (flushTimer !== null) return;

  let attempts = 0;

  flushTimer = setInterval(() => {
    attempts += 1;

    const ready = flushPending();
    const drained = pendingAttributes === null && eventQueue.length === 0;

    if ((ready && drained) || attempts >= 100) {
      if (flushTimer !== null) {
        clearInterval(flushTimer);
        flushTimer = null;
      }
    }
  }, 300);
}

function trackPage(rawPath: string): void {
  if (typeof window === "undefined") return;

  const path = rawPath || "/";

  // Deduplicate: a given route is only ever reported once, even across
  // remounts, StrictMode double effects, or re-renders on the same route.
  if (lastTrackedPath === path) return;

  const { name, title } = resolveTawkPage(path);

  // Keep the tab + Tawk.to's built-in navigation record in sync with the page.
  document.title = title;

  // Privacy: only origin + path, never the query string or hash.
  const url = `${window.location.origin}${window.location.pathname}`;
  const previous = previousPath ? resolveTawkPage(previousPath).name : "";
  const time = new Date().toISOString();

  lastTrackedPath = path;
  previousPath = path;

  // Key names are alphanumeric only, as Tawk.to requires for custom attributes.
  pendingAttributes = {
    currentPage: name,
    currentPageTitle: title,
    currentPageUrl: url,
    navigationTime: time,
    previousPage: previous || "—",
  };

  eventQueue.push({
    name: `Navigated to ${name}`,
    meta: {
      page: name,
      title,
      url,
      previous: previous || "—",
      time,
    },
  });

  if (flushPending()) {
    if (pendingAttributes !== null || eventQueue.length > 0) {
      ensureFlusher();
    }
  } else {
    ensureFlusher();
  }
}

export function TawkTo() {
  const propertyId = process.env.NEXT_PUBLIC_TAWKTO_PROPERTY_ID;
  const widgetId = process.env.NEXT_PUBLIC_TAWKTO_WIDGET_ID || "default";
  const pathname = usePathname();

  useEffect(() => {
    if (!propertyId) return;

    trackPage(pathname || "/");
  }, [pathname, propertyId]);

  if (!propertyId) {
    return null;
  }

  return (
    <Script id="tawk-to" strategy="afterInteractive">
      {`
        var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
        (function () {
          var s1 = document.createElement("script"),
            s0 = document.getElementsByTagName("script")[0];
          s1.async = true;
          s1.src = "https://embed.tawk.to/${propertyId}/${widgetId}";
          s1.charset = "UTF-8";
          s1.setAttribute("crossorigin", "*");
          s0.parentNode.insertBefore(s1, s0);
        })();
      `}
    </Script>
  );
}
