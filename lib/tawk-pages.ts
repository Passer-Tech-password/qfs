/**
 * Maps the app's actual App Router routes to friendly page names for Tawk.to
 * visitor navigation tracking.
 *
 * Tawk.to reads `document.title` when it records a navigation, and the app only
 * declares a single title in the root layout (client pages cannot export
 * metadata), so every page previously reported the same site title. This map
 * supplies a per-route name/title so operators can see exactly where a visitor
 * is. Keep it in sync with the pages under `app/`.
 */

export type TawkPageInfo = {
  /** Friendly page name shown to the operator. */
  name: string;
  /** Document title applied while the visitor is on the page. */
  title: string;
};

const BRAND = "Qfstier-4bwallet";
const HOME_TITLE = "Qfstier-4bwallet | Sovereign Digital Asset Security";

const PAGE_NAMES: Record<string, string> = {
  // Public / marketing
  "/": "Home Page",
  "/about": "About Page",
  "/whitepaper": "Whitepaper",
  "/login": "Login Page",
  "/register": "Create Account Page",
  "/reset-password": "Reset Password Page",
  "/verify-email": "Email Verification Page",

  // Dashboard / wallet
  "/dashboard": "Wallet Overview",
  "/dashboard/deposit/new": "Deposit Page",
  "/dashboard/deposits": "Deposit History",
  "/dashboard/send": "Send Funds Page",
  "/dashboard/swap": "Swap Assets Page",
  "/dashboard/swaps": "Swap History",
  "/dashboard/payout/request": "Withdrawal / Payout Page",
  "/dashboard/payouts": "Payout History",
  "/dashboard/qfs-card": "QFS Card Page",
  "/dashboard/qr-payment": "QR Payment Page",
  "/dashboard/qr-payments": "QR Payment History",
  "/dashboard/fixed-deposit/new": "New Fixed Deposit Page",
  "/dashboard/fixed-deposits": "Fixed Deposits Page",
  "/dashboard/dispute": "Raise Dispute Page",
  "/dashboard/escrow/new": "New Escrow Page",
  "/dashboard/escrows": "Escrow Page",
  "/dashboard/bill/pay": "Pay Bill Page",
  "/dashboard/bills": "Bills Page",
  "/dashboard/invoice/create": "Create Invoice Page",
  "/dashboard/invoices": "Invoices Page",
  "/dashboard/request/new": "Request Money Page",
  "/dashboard/requests": "Money Requests Page",
  "/dashboard/tickets": "Support Page",
  "/dashboard/transfers": "Transaction History",
  "/dashboard/history": "Transaction History",
  "/dashboard/voucher/create": "Create Voucher Page",
  "/dashboard/voucher/redeem": "Redeem Voucher Page",
  "/dashboard/vouchers": "Vouchers Page",
  "/dashboard/notifications": "Notifications Page",
  "/dashboard/notifications/all": "All Notifications Page",
  "/dashboard/profile": "Profile Settings",
  "/dashboard/kyc": "Account Verification Page",
  "/dashboard/security": "Security Settings",

  // Admin console
  "/admin": "Admin Dashboard",
  "/admin/login": "Admin Login Page",
  "/admin/users": "Admin · Users",
  "/admin/requests": "Admin · Money Requests",
  "/admin/funding": "Admin · Funding",
  "/admin/kyc": "Admin · KYC Review",
  "/admin/account-requests": "Admin · Account Requests",
  "/admin/announcements": "Admin · Announcements",
  "/admin/tickets": "Admin · Tickets",
  "/admin/activities": "Admin · Activities",
  "/admin/audit": "Admin · Audit Log",
  "/admin/content": "Admin · Content",
  "/admin/deposit-addresses": "Admin · Deposit Addresses",
  "/admin/security": "Admin · Security",
  "/admin/settings": "Admin · Settings",
};

/** Strips query/hash and trailing slashes so only a clean route path remains. */
function normalizePath(pathname: string): string {
  if (!pathname) return "/";

  const clean = pathname.split("?")[0].split("#")[0];
  const trimmed = clean.replace(/\/+$/, "");

  return trimmed === "" ? "/" : trimmed;
}

/** Builds a readable label for routes not listed in PAGE_NAMES. */
function prettify(path: string): string {
  const parts = path.replace(/^\/+/, "").split("/").filter(Boolean);

  if (parts.length === 0) return "Home Page";

  return parts
    .map((part) =>
      part.replace(/[-_]/g, " ").replace(/\b\w/g, (character) => character.toUpperCase()),
    )
    .join(" · ");
}

export function resolveTawkPage(pathname: string): TawkPageInfo {
  const path = normalizePath(pathname);
  const name = PAGE_NAMES[path] ?? prettify(path);
  const title = path === "/" ? HOME_TITLE : `${name} | ${BRAND}`;

  return { name, title };
}

/**
 * True when the route belongs to the admin portal — the admin login page and
 * every page of the admin dashboard (`/admin`, `/admin/login`, `/admin/users`,
 * …). The Tawk.to widget is hidden on these routes only; all public and
 * regular user pages keep live chat.
 */
export function isAdminRoute(pathname: string): boolean {
  const path = normalizePath(pathname);

  return path === "/admin" || path.startsWith("/admin/");
}
