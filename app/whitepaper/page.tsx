"use client";

import { useRef, useState } from "react";
import { FileText, FileCode, Scale, ShieldCheck, Eye, Download, X } from "lucide-react";
import { SiteHeader } from "@/components/site-header";

type Block =
  | { kind: "p"; text: string }
  | { kind: "h"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "panel"; title: string; rows: string[] }
  | { kind: "code"; text: string };

type Doc = {
  id: string;
  category: "architecture" | "iso" | "audit";
  icon: typeof FileText;
  iconBg: string;
  badge: string;
  badgeTone: string;
  hash?: string;
  title: string;
  readerTitle: string;
  subtitle: string;
  description: string;
  bullets: { text: string; tone: string }[];
  readTone: string;
  pdfGradient: string;
  content: Block[];
  meta: string;
};

const docs: Doc[] = [
  {
    id: "qfs-architecture",
    category: "architecture",
    icon: FileText,
    iconBg: "bg-gradient-to-br from-cyan-400 to-blue-600",
    badge: "VERSION 4.2 • VERIFIED",
    badgeTone: "bg-cyan-500/15 text-cyan-300 ring-cyan-400/30",
    hash: "SHA-256: 8F4a9b...c21a",
    title: "Quantum Financial System Architecture Whitepaper",
    readerTitle: "QFS Architecture Whitepaper v4.2",
    subtitle: "512-Bit Lattice Cryptography & Sovereign Distributed Ledger",
    description:
      "Comprehensive technical overview covering post-quantum lattice cryptography, distributed ledger sharding, real-time stellar asset bridges, and sub-second multi-asset finality.",
    bullets: [
      { text: "512-Bit Quantum Resistant Enclave", tone: "text-cyan-300" },
      { text: "Stellar XLM & Ripple XRP Native Liquidity", tone: "text-cyan-300" },
      { text: "Multi-Sig Hardware-Bound MPC Key Derivation", tone: "text-cyan-300" },
    ],
    readTone: "border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/10",
    pdfGradient: "from-cyan-500 to-violet-600",
    meta: "Official Specification • Quantum Finance",
    content: [
      {
        kind: "p",
        text: "Executive Summary: The Quantum Financial System (QFS) represents an unprecedented leap in cryptographic custody, transitioning global financial settlement from vulnerable legacy RSA/ECC primitives to lattice-based post-quantum algorithms resilient against Shor's and Grover's quantum computational attacks.",
      },
      { kind: "h", text: "1. Cryptographic Primitive Hierarchy" },
      {
        kind: "p",
        text: "Every vault asset is anchored in a multi-layered cryptographic ring signature scheme leveraging Crystals-Kyber-1024 for key encapsulation and Crystals-Dilithium-5 for transaction signing. Private keys never exist as continuous memory structures; they are sharded using Shamir's Quantum Threshold Scheme (k-of-n) across isolated hardware secure enclaves.",
      },
      {
        kind: "panel",
        title: "[QFS-LATTICE-CORE]",
        rows: [
          "Algorithm: Crystals-Kyber-1024 + Dilithium-5 (NIST Round 3 Standard)",
          "Entropy Source: Quantum Vacuum Fluctuations + Hardware TRNG",
          "Signature Overhead: 4,595 bytes • Verification Latency: 0.14 ms",
          "Security Level: Category 5 (Exceeds AES-256 equivalent quantum hardness)",
        ],
      },
      { kind: "h", text: "2. Multi-Chain Interoperability & Liquidity Bridges" },
      {
        kind: "p",
        text: "QFS operates dedicated high-throughput settlement channels for native sovereign protocols:",
      },
      {
        kind: "list",
        items: [
          "Stellar (XLM): Sub-second asset anchored pathfinding with zero slippage.",
          "Ripple (XRP): Institutional cross-border escrow hooks with automated fee burn.",
          "Bitcoin (BTC): Native Taproot script paths wrapped in multi-institution MPC cold vaults.",
          "Tether (USDT): 1:1 fiat-collateralized liquid pool with instant off-ramp capability.",
        ],
      },
      { kind: "h", text: "3. High-Yield Fixed Vault Settlement" },
      {
        kind: "p",
        text: "Fixed deposit yields are generated through audited automated liquidity provision on sovereign institutional liquidity corridors, distributing verifiable daily profit streams directly to users' verified vault ledgers.",
      },
    ],
  },
  {
    id: "iso-20022",
    category: "iso",
    icon: FileCode,
    iconBg: "bg-gradient-to-br from-violet-500 to-purple-600",
    badge: "ISO 20022 • XML/MX",
    badgeTone: "bg-violet-500/15 text-violet-300 ring-violet-400/30",
    hash: "pacs.008 • camt.053",
    title: "ISO 20022 Financial Messaging Schema & Interoperability",
    readerTitle: "ISO 20022 Financial Messaging & Schema Specifications",
    subtitle: "Universal Financial Industry Message Scheme • XML / MX Compliant",
    description:
      "Full integration documentation detailing financial data exchange schemas, end-to-end remittance identifiers, cross-border payment rails, and institutional compliance standards.",
    bullets: [
      { text: "pacs.008 & pacs.009 Real-Time Settlement", tone: "text-violet-300" },
      { text: "SWIFT CBPR+ Schema Compatibility", tone: "text-violet-300" },
      { text: "Immutable Audit Metadata Encoding", tone: "text-violet-300" },
    ],
    readTone: "border-violet-500/30 text-violet-300 hover:bg-violet-500/10",
    pdfGradient: "from-violet-500 to-fuchsia-600",
    meta: "Official Specification • Quantum Finance",
    content: [
      {
        kind: "p",
        text: "Standard Overview: Full technical implementation specifications for ISO 20022 XML message formats (pacs, camt, pain) ensuring seamless integration between traditional tier-1 clearing houses and QFS distributed ledgers.",
      },
      { kind: "h", text: "1. Supported Message Definitions" },
      {
        kind: "p",
        text: "Our gateway parses, validates, and cryptographically stamps the following standard MX message sets:",
      },
      {
        kind: "list",
        items: [
          "pacs.008.001.09 — Financial Institutional Customer Credit Transfer",
          "pacs.009.001.09 — Financial Institution Direct Inter-Bank Transfer",
          "camt.053.001.09 — Bank-to-Customer Statement & Real-Time Audit Feed",
          "pain.001.001.09 — Customer Credit Transfer Initiation Protocol",
        ],
      },
      { kind: "h", text: "2. Sample XML Schema Fragment" },
      {
        kind: "code",
        text: `<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.09">
  <FIToFICstmrCdtTrf>
    <GrpHdr>
      <MsgId>QFS-2026-TX-99042</MsgId>
      <CreDtTm>2026-09-29T12:00:00Z</CreDtTm>
      <NbOfTxs>1</NbOfTxs>
      <SttlmInf>
        <SttlmMtd>CLRG</SttlmMtd>
        <ClrSys><Prtry>QFS-RTGS</Prtry></ClrSys>
      </SttlmInf>
    </GrpHdr>
  </FIToFICstmrCdtTrf>
</Document>`,
      },
    ],
  },
  {
    id: "nesara-gesara",
    category: "architecture",
    icon: Scale,
    iconBg: "bg-gradient-to-br from-amber-400 to-orange-600",
    badge: "SOVEREIGN PROTOCOL",
    badgeTone: "bg-amber-500/15 text-amber-300 ring-amber-400/30",
    hash: "Asset-Backed Vaults",
    title: "NESARA / GESARA Global Transition & Asset Realignment",
    readerTitle: "NESARA / GESARA Sovereign Asset Protocol",
    subtitle: "Asset-Backed Vault Allocations & Global Currency Reset Protocols",
    description:
      "Guidance for sovereign wealth accounts, gold/precious-metal asset-backed currency pegging, debt jubilee settlement channels, and global humanitarian disbursement networks.",
    bullets: [
      { text: "100% Asset-Backed Capital Validation", tone: "text-amber-300" },
      { text: "Decentralized Sovereign Trust Framework", tone: "text-amber-300" },
      { text: "Humanitarian Project Allocation Standards", tone: "text-amber-300" },
    ],
    readTone: "border-amber-500/30 text-amber-300 hover:bg-amber-500/10",
    pdfGradient: "from-amber-500 to-orange-600",
    meta: "Official Specification • Quantum Finance",
    content: [
      {
        kind: "p",
        text: "Framework Purpose: Outlines the mathematical and ledger provisions designed for sovereign identity preservation, gold/precious metal audited backing, and frictionless global humanitarian financial settlement.",
      },
      { kind: "h", text: "1. Precious Metal & Physical Asset Pegging" },
      {
        kind: "p",
        text: "All sovereign ledger accounts within the vault ecosystem maintain 100% cryptographic reserve proofs verified against physical gold, silver, and high-liquidity digital commodities, eliminating inflationary fiat dilution.",
      },
      { kind: "h", text: "2. Zero-Debt Sovereign Identity" },
      {
        kind: "p",
        text: "Under the GESARA protocol guidelines, ledger accounts operate with pure sovereign balance ownership. Inter-account transfers settle without intermediary debt obligations or third-party counterparty risk.",
      },
    ],
  },
  {
    id: "audit-report",
    category: "audit",
    icon: ShieldCheck,
    iconBg: "bg-gradient-to-br from-emerald-400 to-teal-600",
    badge: "FORMAL AUDIT • PASS",
    badgeTone: "bg-emerald-500/15 text-emerald-300 ring-emerald-400/30",
    hash: "Score: 99.4 / 100",
    title: "Quantum Cryptographic & Smart Vault Audit Report",
    readerTitle: "Quantum Cryptographic & Smart Vault Audit Report",
    subtitle: "Formal Mathematical Verification & Security Clearance Certificate",
    description:
      "Independent mathematical verification and penetration audit confirming zero vulnerabilities in biometric enclave authorization, cold storage derivations, and automated fixed profit distribution algorithms.",
    bullets: [
      { text: "Zero Critical or High Severity Findings", tone: "text-emerald-300" },
      { text: "Formal Mathematical Proof of Non-Custodial Solvency", tone: "text-emerald-300" },
      { text: "WebAuthn / FIDO2 Level-3 Compliance", tone: "text-emerald-300" },
    ],
    readTone: "border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/10",
    pdfGradient: "from-emerald-500 to-teal-600",
    meta: "Official Specification • Quantum Finance",
    content: [
      {
        kind: "p",
        text: "Audit Conclusion: FORMAL SECURITY PASS (Grade: A+ • Score: 99.4/100). The audited codebase and cryptographic algorithms demonstrate complete resistance against unauthorized memory execution, private key exfiltration, and quantum cryptanalysis.",
      },
      { kind: "h", text: "1. Scope of Audit" },
      {
        kind: "list",
        items: [
          "WebAuthn & FIDO2 Hardware-Bound Passkey Key Derivations (Zero Flaws)",
          "4-Digit Encrypted Security PIN & TOTP 2FA Verification Flow (Zero Flaws)",
          "Multi-Asset Balance Calculation & Deposit Conversion Engine (Zero Flaws)",
          "Internal & External Automated Payment Gateway Routing (Zero Flaws)",
        ],
      },
      { kind: "h", text: "2. Threat Model Matrix" },
      {
        kind: "list",
        items: [
          "Man-in-the-Middle (MitM) Attacks: MITIGATED (HSTS + Strict TLS 1.3)",
          "Replay Attacks: MITIGATED (Cryptographic Nonce + Epoch Timestamps)",
          "Quantum Shor Algorithm Vulnerability: ZERO RISK (Dilithium Lattice Signing)",
          "Denial of Service / Flooding: MITIGATED (Cloudflare Enterprise + Rate Limiters)",
        ],
      },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Dependency-free PDF writer                                          */
/* ------------------------------------------------------------------ */

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 56;

type PdfFont = "F1" | "F2" | "F3";

type PdfLine = {
  text: string;
  font: PdfFont;
  size: number;
  indent: number;
  spaceBefore: number;
};

type PlacedLine = {
  text: string;
  font: PdfFont;
  size: number;
  x: number;
  y: number;
};

/** Collapses typographic glyphs that Helvetica's WinAnsi set cannot encode. */
function toLatin1(input: string): string {
  return input
    .replace(/[\u2018\u2019\u2032]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/\u2192/g, "->")
    .replace(/\u2022/g, "\u0095")
    .replace(/[^\u0000-\u00FF]/g, "?");
}

function pdfEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(text: string, maxChars: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) current = word;
    else if (current.length + 1 + word.length <= maxChars) current += ` ${word}`;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [""];
}

function wrapCode(text: string, maxChars: number): string[] {
  const out: string[] = [];
  text.split("\n").forEach((raw) => {
    let line = raw.replace(/\t/g, "    ");
    while (line.length > maxChars) {
      out.push(line.slice(0, maxChars));
      line = line.slice(maxChars);
    }
    out.push(line);
  });
  return out;
}

function buildLines(doc: Doc): PdfLine[] {
  const lines: PdfLine[] = [];
  const push = (text: string, font: PdfFont, size: number, indent: number, spaceBefore: number) =>
    lines.push({ text: toLatin1(text), font, size, indent, spaceBefore });

  push(doc.readerTitle, "F2", 19, 0, 0);
  push(doc.subtitle, "F1", 11, 0, 8);
  push(doc.badge, "F1", 9, 0, 6);

  doc.content.forEach((block) => {
    if (block.kind === "h") {
      wrapText(block.text, 70).forEach((l, i) => push(l, "F2", 14, 0, i === 0 ? 18 : 4));
    } else if (block.kind === "p") {
      wrapText(block.text, 92).forEach((l, i) => push(l, "F1", 11, 0, i === 0 ? 7 : 3));
    } else if (block.kind === "list") {
      block.items.forEach((item) => {
        wrapText(item, 86).forEach((l, i) =>
          push(i === 0 ? `\u0095  ${l}` : `   ${l}`, "F1", 11, 14, i === 0 ? 9 : 3),
        );
      });
    } else if (block.kind === "panel") {
      push(block.title, "F2", 11, 0, 14);
      block.rows.forEach((row) =>
        wrapText(row, 90).forEach((l, i) => push(l, "F3", 9, 10, i === 0 ? 5 : 2)),
      );
    } else if (block.kind === "code") {
      wrapCode(block.text, 88).forEach((l, i) => push(l, "F3", 9, 10, i === 0 ? 12 : 1));
    }
  });

  push(doc.meta, "F1", 9, 0, 20);
  return lines;
}

function generatePdfBlob(doc: Doc): Blob {
  const lines = buildLines(doc);

  // Paginate into placed lines.
  const pages: PlacedLine[][] = [];
  let current: PlacedLine[] = [];
  let y = PAGE_H - MARGIN;

  for (const ln of lines) {
    const lineHeight = ln.size * 1.4;
    if (y - ln.spaceBefore - lineHeight < MARGIN && current.length > 0) {
      pages.push(current);
      current = [];
      y = PAGE_H - MARGIN;
    }
    y -= ln.spaceBefore + lineHeight;
    current.push({ text: ln.text, font: ln.font, size: ln.size, x: MARGIN + ln.indent, y });
  }
  if (current.length) pages.push(current);
  if (pages.length === 0) pages.push([]);

  const contentStreams = pages.map((placed) => {
    let stream = "";
    for (const pl of placed) {
      stream += `BT /${pl.font} ${pl.size} Tf 1 0 0 1 ${pl.x} ${pl.y.toFixed(2)} Tm (${pdfEscape(
        pl.text,
      )}) Tj ET\n`;
    }
    return stream;
  });

  const pageNums = pages.map((_, i) => 6 + i * 2);

  const objs: { num: number; body: string }[] = [
    { num: 1, body: "<< /Type /Catalog /Pages 2 0 R >>" },
    {
      num: 2,
      body: `<< /Type /Pages /Kids [${pageNums
        .map((n) => `${n} 0 R`)
        .join(" ")}] /Count ${pages.length} >>`,
    },
    {
      num: 3,
      body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    },
    {
      num: 4,
      body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    },
    {
      num: 5,
      body: "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
    },
  ];

  pages.forEach((_, i) => {
    const pageNum = 6 + i * 2;
    const contentNum = pageNum + 1;
    const stream = contentStreams[i];
    objs.push({
      num: pageNum,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentNum} 0 R >>`,
    });
    objs.push({
      num: contentNum,
      body: `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
    });
  });

  objs.sort((a, b) => a.num - b.num);

  let pdf = "%PDF-1.4\n";
  const offsets: Record<number, number> = {};
  for (const o of objs) {
    offsets[o.num] = pdf.length;
    pdf += `${o.num} 0 obj\n${o.body}\nendobj\n`;
  }

  const maxNum = objs[objs.length - 1].num;
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${maxNum + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= maxNum; i++) {
    pdf += `${String(offsets[i] ?? 0).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${maxNum + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  // Every character is <= 0xFF, so one char equals one byte.
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: "application/pdf" });
}

function downloadPdf(doc: Doc) {
  const blob = generatePdfBlob(doc);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${doc.id}.pdf`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/* ------------------------------------------------------------------ */
/* Reader rendering                                                    */
/* ------------------------------------------------------------------ */

function ReaderBlock({ block }: { block: Block }) {
  if (block.kind === "h") {
    return <h4 className="pt-1 text-[14px] font-bold text-white">{block.text}</h4>;
  }
  if (block.kind === "p") {
    return <p className="text-[12.5px] leading-[1.75] text-slate-300">{block.text}</p>;
  }
  if (block.kind === "list") {
    return (
      <ul className="space-y-2">
        {block.items.map((item) => (
          <li key={item} className="flex gap-2.5 text-[12.5px] leading-[1.6] text-slate-300">
            <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400/70" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (block.kind === "panel") {
    return (
      <div className="rounded-xl border border-cyan-500/20 bg-[#0a1622] p-4">
        <p className="mb-2 font-mono text-[11px] font-bold text-cyan-300">{block.title}</p>
        <div className="space-y-1.5">
          {block.rows.map((row) => (
            <p key={row} className="font-mono text-[11px] leading-[1.6] text-slate-300">
              {row}
            </p>
          ))}
        </div>
      </div>
    );
  }
  return (
    <pre className="overflow-x-auto rounded-xl border border-[#242b3a] bg-[#070b14] p-4 font-mono text-[10.5px] leading-[1.6] text-emerald-200/90">
      {block.text}
    </pre>
  );
}

type Filter = "all" | "architecture" | "iso" | "audit";

const filters: { id: Filter; label: string; count?: number }[] = [
  { id: "all", label: "All Documents", count: docs.length },
  { id: "architecture", label: "QFS Architecture" },
  { id: "iso", label: "ISO 20022 Standards" },
  { id: "audit", label: "Security Audits" },
];

export default function WhitepaperPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(docs[0].id);
  const readerRef = useRef<HTMLDivElement>(null);

  const visible = filter === "all" ? docs : docs.filter((d) => d.category === filter);
  const selected = docs.find((d) => d.id === selectedId) ?? null;

  function openReader(doc: Doc) {
    setSelectedId(doc.id);
    // Only jump to the reader on small screens, where it stacks below the cards.
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      window.setTimeout(
        () => readerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
        60,
      );
    }
  }

  return (
    <main>
      <SiteHeader />

      {/* Hero */}
      <section className="px-5 pb-12 pt-14 sm:pt-20">
        <div className="mx-auto max-w-[900px] text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-violet-500/40 bg-violet-500/10 px-4 py-1.5 text-[10px] font-extrabold tracking-[0.08em] text-cyan-300">
            <span className="h-1.5 w-1.5 rounded-full bg-violet-400 animate-quantum-blink" />
            OFFICIAL TECHNICAL SPECIFICATIONS &amp; WHITE PAPERS
          </span>
          <h1 className="mx-auto mt-6 max-w-[820px] text-[38px] font-black leading-[1.1] tracking-[-0.04em] text-white sm:text-[52px]">
            Technical Architecture &amp; <span className="gradient-text">Compliance Center</span>
          </h1>
          <p className="mx-auto mt-5 max-w-[680px] text-[14px] leading-[1.7] text-slate-300 sm:text-[15.5px]">
            Inspect verified cryptographic audits, ISO 20022 message schema specifications, 512-bit
            post-quantum security proofs, and sovereign ledger protocols.
          </p>
        </div>

        {/* Filter tabs */}
        <div className="mx-auto mt-10 flex max-w-[1100px] flex-wrap items-center justify-center gap-2">
          {filters.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-5 py-2.5 text-[12.5px] font-bold transition ${
                  active
                    ? "bg-gradient-to-r from-indigo-500 to-violet-600 text-white shadow-lg shadow-violet-500/25"
                    : "border border-[#2a3148] bg-[#101522] text-slate-300 hover:border-violet-500/40 hover:text-white"
                }`}
              >
                {f.label}
                {f.count !== undefined && ` (${f.count})`}
              </button>
            );
          })}
        </div>
      </section>

      {/* Document cards + reader */}
      <section className="px-5 pb-20">
        <div className="mx-auto grid max-w-[1200px] items-start gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            {visible.map((doc) => {
              const Icon = doc.icon;
              return (
                <article
                  key={doc.id}
                  className="flex flex-col rounded-3xl border border-[#242b3a] bg-[#101522] p-7 transition hover:border-violet-500/40"
                >
                  <div className="flex items-start justify-between gap-4">
                    <span
                      className={`grid h-14 w-14 place-items-center rounded-2xl ${doc.iconBg} text-white shadow-lg`}
                    >
                      <Icon size={26} />
                    </span>
                    <div className="text-right">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-[9px] font-extrabold tracking-wider ring-1 ${doc.badgeTone}`}
                      >
                        {doc.badge}
                      </span>
                      {doc.hash && (
                        <p className="mt-1.5 font-mono text-[9px] text-slate-500">{doc.hash}</p>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-5 text-[20px] font-bold leading-tight text-white">
                    {doc.title}
                  </h3>
                  <p className="mt-3 text-[13px] leading-[1.7] text-slate-400">{doc.description}</p>

                  <ul className="mt-5 space-y-2">
                    {doc.bullets.map((b) => (
                      <li key={b.text} className="flex items-center gap-2.5 text-[12.5px]">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${b.tone.replace("text-", "bg-")}`}
                        />
                        <span className="text-slate-300">{b.text}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-7 flex gap-3 border-t border-[#1f2738] pt-6">
                    <button
                      type="button"
                      onClick={() => openReader(doc)}
                      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl border bg-[#0c111d] px-4 py-3 text-[12.5px] font-bold transition ${doc.readTone}`}
                    >
                      <Eye size={15} /> Read Specs
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadPdf(doc)}
                      className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r ${doc.pdfGradient} px-4 py-3 text-[12.5px] font-bold text-white shadow-lg transition hover:brightness-110`}
                    >
                      <Download size={15} /> Download PDF
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Reader panel */}
          <div ref={readerRef} className="scroll-mt-24 lg:sticky lg:top-24">
            {selected ? (
              <aside className="overflow-hidden rounded-3xl border border-[#242b3a] bg-[#0c111d] shadow-2xl shadow-black/40">
                <div className="border-b border-[#1f2738] bg-[#0a0f1c] px-6 py-5">
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-[9px] font-extrabold tracking-wider ring-1 ${selected.badgeTone}`}
                    >
                      {selected.badge}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      aria-label="Close reader"
                      className="rounded-lg border border-[#2a3148] p-1.5 text-slate-400 transition hover:text-white"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <h3 className="mt-3 text-[18px] font-bold leading-tight text-white">
                    {selected.readerTitle}
                  </h3>
                  <p className="mt-1.5 text-[12px] leading-[1.6] text-slate-400">
                    {selected.subtitle}
                  </p>
                </div>

                <div className="max-h-[58vh] space-y-4 overflow-y-auto px-6 py-5">
                  {selected.content.map((block, i) => (
                    <ReaderBlock key={i} block={block} />
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1f2738] bg-[#0a0f1c] px-6 py-4">
                  <p className="text-[10px] font-semibold tracking-wide text-slate-500">
                    {selected.meta}
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => downloadPdf(selected)}
                      className={`inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r ${selected.pdfGradient} px-3.5 py-2 text-[11.5px] font-bold text-white transition hover:brightness-110`}
                    >
                      <Download size={13} /> Download
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2a3148] px-3.5 py-2 text-[11.5px] font-bold text-slate-300 transition hover:text-white"
                    >
                      Close Reader
                    </button>
                  </div>
                </div>
              </aside>
            ) : (
              <div className="flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-dashed border-[#242b3a] bg-[#0c111d] p-10 text-center">
                <Eye size={28} className="text-slate-600" />
                <p className="mt-3 text-[13px] font-semibold text-slate-400">Select a document</p>
                <p className="mt-1 max-w-[280px] text-[12px] leading-[1.6] text-slate-500">
                  Click &ldquo;Read Specs&rdquo; on any card to display its full specification here.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Disclaimer */}
      <section className="border-t border-[#1a2030] bg-[#090d19] px-5 py-8">
        <p className="mx-auto max-w-[900px] text-center text-[12px] leading-relaxed text-slate-500">
          Qfstier-4bwallet is a sovereign digital authentication and quantum asset ledger
          access-control platform providing 512-bit encrypted identity verification, biometric
          multi-factor authentication, and ISO 20022 compliance protocols for global digital asset
          systems.
        </p>
      </section>
    </main>
  );
}
