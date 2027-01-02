"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { Check, ChevronDown, Globe } from "lucide-react";

/**
 * Site-wide Google Translate integration.
 *
 * Two pieces work together:
 *
 *   1. <GoogleTranslate /> — mounted once in the root layout. It loads the
 *      official Google Translate `element.js` script once and renders a
 *      visually hidden `#google_translate_element` container. The script's
 *      native banner, tooltip and gadget chrome are hidden with CSS (see
 *      globals.css) so only our own styled control is ever visible.
 *
 *   2. <LanguageSwitcher /> — our own accessible dropdown, placed in the site
 *      header, the dashboard top bar and the admin top bar.
 *
 * How the language is applied
 * ---------------------------
 * Google Translate is a page-level translator that reads a `googtrans` cookie
 * (`/en/<target>`) and the value of its own hidden `.goog-te-combo` select.
 * Selecting a language therefore:
 *   - writes the `googtrans` cookie so the choice survives reloads and future
 *     visits, and
 *   - flips the hidden Google select in place, which translates the current
 *     DOM immediately — no full page reload needed.
 * If the Google widget has not loaded yet (or is blocked by the network) we
 * fall back to a page reload so the cookie still takes effect.
 *
 * Because this is a single-page app, client-side navigation does not reload the
 * document, so a route effect re-applies the active language whenever the route
 * changes.
 */

const STORAGE_SOURCE_LANGUAGE = "en";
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

let activeLanguage = "en";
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
  return "en";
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
  if (typeof document === "undefined") return "en";

  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]*)/);
  if (!match) return "en";

  const value = match[1].replace(/%2F/gi, "/");
  const parts = value.split("/").filter(Boolean);
  const target = parts[parts.length - 1] ?? "";

  return !target || target === STORAGE_SOURCE_LANGUAGE ? "en" : target;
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
    if (code === STORAGE_SOURCE_LANGUAGE) {
      // Clearing the cookie restores the original (untranslated) page.
      document.cookie = `${COOKIE_NAME}=;path=/${domain};${expired}`;
      document.cookie = `${COOKIE_NAME}=;path=/${domain}`;
    } else {
      const value = `/${STORAGE_SOURCE_LANGUAGE}/${code}`;
      document.cookie = `${COOKIE_NAME}=${value};path=/${domain}`;
    }
  });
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
  if (code === STORAGE_SOURCE_LANGUAGE) {
    const hasEmpty = Array.from(combo.options).some((option) => option.value === "");
    target = hasEmpty ? "" : STORAGE_SOURCE_LANGUAGE;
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

  // Translate in place; only reload if the widget has not loaded at all.
  if (!applyToCombo(code)) {
    window.location.reload();
  }
}

/* ------------------------------------------------------------------ */
/* Components                                                          */
/* ------------------------------------------------------------------ */

export function GoogleTranslate() {
  const pathname = usePathname();

  // Restore the remembered language on first mount (cookie is client-only).
  useEffect(() => {
    const remembered = readCookieLanguage();
    if (remembered !== activeLanguage) setActiveLanguage(remembered);
  }, []);

  // The widget calls this back the moment it has finished initializing, so the
  // remembered language is applied even if the script loads late.
  useEffect(() => {
    const globalWindow = window as unknown as { __qfsApplyTranslate?: () => void };
    globalWindow.__qfsApplyTranslate = () => {
      if (activeLanguage !== STORAGE_SOURCE_LANGUAGE) applyToComboWithRetry(activeLanguage);
    };
    return () => {
      delete globalWindow.__qfsApplyTranslate;
    };
  }, []);

  // Client-side navigation does not reload the page, so re-apply the active
  // language after each route change.
  useEffect(() => {
    if (activeLanguage === STORAGE_SOURCE_LANGUAGE) return;
    const timer = window.setTimeout(() => applyToComboWithRetry(activeLanguage), 250);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <>
      <Script id="google-translate-loader" strategy="afterInteractive">
        {`
          (function () {
            if (window.__qfsGoogleTranslateInit) return;
            window.__qfsGoogleTranslateInit = true;
            window.googleTranslateElementInit = function () {
              try {
                new google.translate.TranslateElement(
                  {
                    pageLanguage: "en",
                    autoDisplay: false,
                    layout: google.translate.TranslateElement.InlineLayout.SIMPLE
                  },
                  "google_translate_element"
                );
              } catch (error) {
                // Never let a translation failure break the page.
              }
              if (typeof window.__qfsApplyTranslate === "function") {
                window.__qfsApplyTranslate();
              }
            };
            var script = document.createElement("script");
            script.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
            script.async = true;
            document.head.appendChild(script);
          })();
        `}
      </Script>
      <div
        id="google_translate_element"
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 -z-10 h-px w-px overflow-hidden opacity-0"
      />
    </>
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
