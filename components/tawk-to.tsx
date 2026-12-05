"use client";

import Script from "next/script";

/**
 * Loads the Tawk.to live-chat widget on the bottom-right of every page.
 *
 * The property and widget IDs are read from the environment so no
 * account-specific values are committed to the repository:
 *   NEXT_PUBLIC_TAWKTO_PROPERTY_ID
 *   NEXT_PUBLIC_TAWKTO_WIDGET_ID   (optional, defaults to "default")
 *
 * When the property ID is missing the widget is skipped entirely, so the
 * site still builds and runs without Tawk.to configured.
 */
export function TawkTo() {
  const propertyId = process.env.NEXT_PUBLIC_TAWKTO_PROPERTY_ID;
  const widgetId = process.env.NEXT_PUBLIC_TAWKTO_WIDGET_ID || "default";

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
