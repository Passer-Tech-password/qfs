"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { Check, ChevronDown, Globe } from "lucide-react";

/**
 * Site-wide Google Translate integration.
 *
 * Two pieces work together:
 *
 *   1. <GoogleTranslate /> — mounted once in the root layout. It renders a
 *      visually hidden `#google_translate_element` container and loads the
 *      official Google Translate `element.js` script **only when a translation
 *      is actually needed** (a language was previously chosen, or the visitor
 *      picks one). The script's native banner, tooltip and gadget chrome are
 *      hidden with CSS (see globals.css) so only our own control is visible.
 *
 *   2. <LanguageSwitcher /> — our own accessible dropdown, placed in the site
 *      header, the dashboard top bar and the admin top bar.
 *
 * Lazy loading — why it matters
 * -----------------------------
 * Google Translate pulls a stylesheet and a script from `gstatic.com`.
 * A stylesheet added to the document blocks the window `load` event until it
 * settles, and several third-party widgets (Tawk.to live chat, for example)
 * only start once `load` has fired. Fetching Google's assets on every page
 * view therefore delayed/broke those widgets for visitors whose network is
 * slow to reach Google. To keep zero impact on everyone else, Google's assets
 * are requested only after the visitor explicitly selects a language, or when
 * a remembered non-English choice is restored from the cookie.
 *
 * How the language is applied
 * ---------------------------
 * Google Translate is a page-level translator that reads a `googtrans` cookie
 * (`/en/<target>`) and the value of its own hidden `.goog-te-combo` select.
 * Selecting a language writes the cookie (so the choice survives reloads) and
 * flips the hidden Google select in place, which translates the current DOM
 * immediately. If the widget is still loading, its init callback applies the
 * pending language as soon as it is ready.
 */

const SOURCE_LANGUAGE = "en";
const COOKIE_NAME = "googtrans";

type Language = { code: string; label: string };

/** Common languages, ordered by reach. Google Translate supports many more. */
const LANGUAGES: Language[] = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "fr", label: "Français" },
  { code: "de", label: "Deutsch" },
  { code: "pt", label: "Português" },
  { code: "it", label: "Italiano" },
  { code: "nl", label: "Nederlands" },
  { code: "ru", label: "Русский" },
  { code: "ar", label: "العربية" },
  { code: "zh-CN", label: "中文（简体）" },
  { code: "zh-TW", label: "中文（繁體）" },
  { code: "ja", label: "日本語" },
  { code: "ko", label: "한국어" },
  { code: "hi", label: "हिन्दी" },
  { code: "tr", label: "Türkçe" },
  { code: "id", label: "Bahasa Indonesia" },
  { code: "vi", label: "Tiếng Việt" },
  { code: "th", label: "ไทย" },
  { code: "pl", label: "Polski" },
  { code: "sv", label: "Svenska" },
];

/* ------------------------------------------------------------------ */
/* Shared language store                                               */
/* ------------------------------------------------------------------ */

let activeLanguage = SOURCE_LANGUAGE;
const languageListeners = new Set<() => void>();

function subscribeLanguage(listener: () => void): () => void {
  languageListeners.add(listener);
  return () => {
    languageListeners.delete(listener);
  };
}

function getLanguageSnapshot(): string {
  return activeLanguage;
}

function getServerLanguageSnapshot(): string {
  return SOURCE_LANGUAGE;
}

function setActiveLanguage(code: string): void {
  if (activeLanguage === code) return;
  activeLanguage = code;
  languageListeners.forEach((listener) => listener());
}

/* ------------------------------------------------------------------ */
/* Cookie helpers                                                      */
/* ------------------------------------------------------------------ */

function readCookieLanguage(): string {
  if (typeof document === "undefined") return SOURCE_LANGUAGE;

  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]*)/);
  if (!match) return SOURCE_LANGUAGE;

  const value = match[1].replace(/%2F/gi, "/");
  const parts = value.split("/").filter(Boolean);
  const target = parts[parts.length - 1] ?? "";

  return !target || target === SOURCE_LANGUAGE ? SOURCE_LANGUAGE : target;
}

function writeCookieLanguage(code: string): void {
  if (typeof document === "undefined") return;

  const host = window.location.hostname;
  const domains = new Set<string>([""]); // empty = current host only
  const parts = host.split(".");
  if (parts.length > 2) {
    domains.add(`;domain=.${parts.slice(-2).join(".")}`);
  }

  const expired = "expires=Thu, 01 Jan 1970 00:00:00 GMT";

  domains.forEach((domain) => {
    if (code === SOURCE_LANGUAGE) {
      // Clearing the cookie restores the original (untranslated) page.
      document.cookie = `${COOKIE_NAME}=;path=/${domain};${expired}`;
      document.cookie = `${COOKIE_NAME}=;path=/${domain}`;
    } else {
      const value = `/${SOURCE_LANGUAGE}/${code}`;
      document.cookie = `${COOKIE_NAME}=${value};path=/${domain}`;
    }
  });
}

/* ------------------------------------------------------------------ */
/* Loading the Google Translate script                                 */
/* ------------------------------------------------------------------ */

type GoogleTranslateElementCtor = new (
  options: { pageLanguage: string; autoDisplay?: boolean; layout?: number },
  elementId: string,
) => void;

type GoogleGlobal = {
  translate?: {
    TranslateElement?: GoogleTranslateElementCtor & {
      InlineLayout?: { SIMPLE?: number };
    };
  };
};

let googleScriptRequested = false;
let googleScriptInjected = false;

/** Appends Google's `element.js` exactly once. */
function injectGoogleTranslateScript(): void {
  if (googleScriptInjected) return;
  googleScriptInjected = true;

  const script = document.createElement("script");
  script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
  script.async = true;
  document.head.appendChild(script);
}

/**
 * Idempotent, on-demand loader for Google's `element.js`.
 *
 * `element.js` injects a render-blocking stylesheet from `gstatic.com`. A
 * stylesheet added to the document while it is still loading delays the window
 * `load` event, and the Tawk.to live-chat embed only starts **after** `load`
 * has fired — so requesting Google's assets during page load would hold the
 * chat widget back (and, on networks that cannot reach Google, prevent it from
 * loading at all). Google's assets are therefore requested only once the page
 * has finished loading, which keeps the chat widget independent of the
 * translator for every visitor.
 */
function loadGoogleTranslateScript(): void {
  if (typeof document === "undefined" || googleScriptRequested) return;
  googleScriptRequested = true;

  const globalWindow = window as unknown as {
    googleTranslateElementInit?: () => void;
    __qfsApplyTranslate?: () => void;
  };

  globalWindow.googleTranslateElementInit = function () {
    try {
      const google = (window as unknown as { google?: GoogleGlobal }).google;
      const TranslateElement = google?.translate?.TranslateElement;
      if (TranslateElement) {
        const layout = TranslateElement.InlineLayout?.SIMPLE;
        new TranslateElement(
          { pageLanguage: SOURCE_LANGUAGE, autoDisplay: false, ...(layout === undefined ? {} : { layout }) },
          "google_translate_element",
        );
      }
    } catch {
      // Never let a translation failure break the page.
    }

    if (typeof globalWindow.__qfsApplyTranslate === "function") {
      globalWindow.__qfsApplyTranslate();
    }
  };

  if (document.readyState === "complete") {
    injectGoogleTranslateScript();
  } else {
    window.addEventListener("load", injectGoogleTranslateScript, { once: true });
  }
}

/* ------------------------------------------------------------------ */
/* Applying a language to the live DOM                                 */
/* ------------------------------------------------------------------ */

/**
 * Flips Google's hidden `.goog-te-combo` select and fires its `change` event,
 * which translates the current DOM in place. Returns false when the widget is
 * not on the page yet.
 */
function applyToCombo(code: string): boolean {
  if (typeof document === "undefined") return false;

  const combo = document.querySelector<HTMLSelectElement>(".goog-te-combo");
  if (!combo) return false;

  let target = code;
  if (code === SOURCE_LANGUAGE) {
    const hasEmpty = Array.from(combo.options).some((option) => option.value === "");
    target = hasEmpty ? "" : SOURCE_LANGUAGE;
  }

  if (combo.value !== target) {
    combo.value = target;
    combo.dispatchEvent(new Event("change"));
  }

  return true;
}

/** Retries {@link applyToCombo} for a short while so a late widget still applies. */
function applyToComboWithRetry(code: string, attempt = 0): void {
  if (applyToCombo(code)) return;
  if (attempt >= 12) return;
  window.setTimeout(() => applyToComboWithRetry(code, attempt + 1), 300);
}

/** Full, user-initiated language change. */
function applyLanguage(code: string): void {
  if (typeof window === "undefined") return;

  writeCookieLanguage(code);
  setActiveLanguage(code);

  // Applies immediately when the widget is ready; otherwise the subscription
  // in <GoogleTranslate /> loads the script and its init callback applies it.
  applyToCombo(code);
}

/* ------------------------------------------------------------------ */
/* Components                                                          */
/* ------------------------------------------------------------------ */

export function GoogleTranslate() {
  const language = useSyncExternalStore(
    subscribeLanguage,
    getLanguageSnapshot,
    getServerLanguageSnapshot,
  );
  const pathname = usePathname();

  // Restore the remembered language on first mount (cookie is client-only).
  useEffect(() => {
    const remembered = readCookieLanguage();
    if (remembered !== activeLanguage) setActiveLanguage(remembered);
  }, []);

  // The widget calls this back the moment it has finished initializing.
  useEffect(() => {
    const globalWindow = window as unknown as { __qfsApplyTranslate?: () => void };
    globalWindow.__qfsApplyTranslate = () => {
      if (activeLanguage !== SOURCE_LANGUAGE) applyToComboWithRetry(activeLanguage);
    };
    return () => {
      delete globalWindow.__qfsApplyTranslate;
    };
  }, []);

  // Google's assets are requested only when a translation is actually needed.
  useEffect(() => {
    if (language !== SOURCE_LANGUAGE) loadGoogleTranslateScript();
  }, [language]);

  // Client-side navigation does not reload the page, so re-apply the active
  // language after each route change.
  useEffect(() => {
    if (activeLanguage === SOURCE_LANGUAGE) return;
    const timer = window.setTimeout(() => applyToComboWithRetry(activeLanguage), 250);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <div
      id="google_translate_element"
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 -z-10 h-px w-px overflow-hidden opacity-0"
    />
  );
}

export function LanguageSwitcher({ variant = "dark" }: { variant?: "dark" | "light" }) {
  const language = useSyncExternalStore(
    subscribeLanguage,
    getLanguageSnapshot,
    getServerLanguageSnapshot,
  );
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = LANGUAGES.find((item) => item.code === language) ?? LANGUAGES[0];

  const isDark = variant === "dark";
  const buttonClasses = isDark
    ? "border-[#252b3b] bg-[#111625] text-slate-200 hover:bg-white/10"
    : "border-[#e6e8f0] bg-white text-slate-600 hover:bg-slate-50";
  const panelClasses = isDark
    ? "border-[#252b3b] bg-[#0b1120] text-slate-200"
    : "border-[#e6e8f0] bg-white text-slate-700";

  function choose(code: string) {
    setOpen(false);
    applyLanguage(code);
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Change language, current language ${current.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex h-10 items-center gap-1.5 rounded-[14px] border px-3 text-[12px] font-semibold transition active:scale-[0.97] sm:h-9 ${buttonClasses}`}
      >
        <Globe size={15} aria-hidden="true" />
        <span className="hidden max-w-[90px] truncate sm:inline">{current.label}</span>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className={`transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Select language"
          className={`absolute right-0 top-[calc(100%+6px)] z-50 max-h-[70vh] w-[220px] overflow-y-auto rounded-xl border py-1 shadow-2xl ${panelClasses}`}
        >
          {LANGUAGES.map((item) => {
            const selected = item.code === language;
            return (
              <button
                key={item.code}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => choose(item.code)}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[13px] transition ${
                  selected
                    ? isDark
                      ? "bg-white/10 text-white"
                      : "bg-slate-100 text-slate-900"
                    : isDark
                      ? "hover:bg-white/5"
                      : "hover:bg-slate-50"
                }`}
              >
                <span>{item.label}</span>
                {selected && <Check size={14} className="shrink-0 text-emerald-500" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
