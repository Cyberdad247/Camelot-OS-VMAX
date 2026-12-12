# Camelot-OS · Invisioned Marketing — `DESIGN.md` Portfolio & Admin PWA Ecosystem Shell

> Comprehensive UI/UX audit and developer specification for the dual-mode **Public Portfolio & Premium Admin Dashboard PWA Ecosystem Shell**, fusing the official **Invisioned Marketing / Camelot-OS Obsidian Spire** identity with modern glassmorphism, purple/cyan accents, Server-Side Inserted (SSI) JSON/HTML slots, and Excalibur Tri-Modal Bio-Auth governance.

---

## 1. Executive UI/UX Audit

The architecture unites a **Public Portfolio** (client-facing showcase) and a **Premium Admin Dashboard** (CMS, revenue ledger, analytics, and SSI inspector) inside one installable Progressive Web App (PWA) ecosystem.

* **Aesthetic Fusion:** "Obsidian Spire × Cyberpunk-Lite" — deep space obsidian canvas (`#050505` / `#080b10`), Knights of the Round architectural citadel backdrop (`workspace_knights_citadel_1797075644070.jpg`), frosted glassmorphism, Sovereign Gold (`#d4af37`) authority accents paired with Neon Purple (`#8b5cf6`) and Cyan (`#06b6d4`) telemetry/visual accents, and high-contrast typography.
* **Official Brand Anchors:**
  * **Primary Emblem**: Invisioned Marketing — Agentic Systems Consulting golden cyber-knight logo (`brand_invisioned_logo_1797075645019.jpg`).
  * **Workspace Canvas**: Knights of the Round citadel backdrop (`workspace_knights_citadel_1797075644070.jpg`) behind calibrated WCAG AA+ readability scrims.
  * **Sovereign Seal & Favicon**: Camelot-OS royal purple & gold crowned cyber-shield crest (`camelot_crown_shield_favicon_1797075646546.jpg` + `/public/favicon.ico`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`).
* **Architecture:** Modular card-based App Shell where static layout chrome is precached via Workbox Service Worker and dynamic payloads (projects, skills, KPIs, payments, leads) are injected from the Express sovereign runtime via REST, SSE projections, and Server-Side Inserted (SSI) slots.
* **Target Audience:** Creative directors, agentic systems architects, developers, and digital agencies managing both a public portfolio and an operational executive CMS from a single PWA.

---

## 2. Design System (Design Tokens)

```css
:root {
  /* Backgrounds */
  --bg-base: #050505;          /* Deepest obsidian void */
  --obsidian: #080b10;         /* Spire neutral canvas */
  --bg-surface: #111116;       /* Card & glass surface */
  --bg-surface-hover: #1a1a22;

  /* Accents (Fused Obsidian Spire Gold + Purple/Cyan Glassmorphism) */
  --gold: #d4af37;             /* Sovereign authority gold */
  --emerald: #10b981;          /* Verified telemetry & receipts */
  --accent-primary: #8b5cf6;   /* Neon Purple */
  --accent-secondary: #06b6d4; /* Cyan */
  --accent-gradient: linear-gradient(135deg, #8b5cf6 0%, #06b6d4 100%);

  /* Typography */
  --text-primary: #ffffff;
  --text-secondary: #a1a1aa;   /* Muted zinc */
  --text-tertiary: #52525b;

  /* Borders & UI Effects */
  --border-color: rgba(255, 255, 255, 0.08);
  --border-highlight: rgba(139, 92, 246, 0.35);
  --glass-bg: rgba(17, 17, 22, 0.72);
  --glass-blur: blur(12px);
}
```

### 2.2 Typography & Anti-Slop Discipline
* **Display Headings:** `Cinzel` (`font-weight: 600–700`, `text-wrap: balance`) for sovereign headings and hero titles.
* **UI & Body:** `Plus Jakarta Sans` (`font-weight: 400–600`, `line-height: 1.6`, `+0.01em` dark-mode optical compensation).
* **Micro-copy, Telemetry & Code:** `JetBrains Mono` (`font-size: 0.75rem`, uppercase tracking, `font-variant-numeric: tabular-nums`).
* **Anti-Slop Guardrails:** Zero static pill enclosures around metadata, zero pulsing status dots, single-line navigation controls (`whitespace-nowrap shrink-0`), and WCAG AA+ contrast across all scrim-backed surfaces.

### 2.3 UI Effects
* **Glassmorphism (`.glass-panel`):** `background: var(--glass-bg); backdrop-filter: var(--glass-blur); border: 1px solid var(--border-color);`
* **Glow Borders (`.glow-border`):** `box-shadow: 0 0 18px rgba(139, 92, 246, 0.16); border: 1px solid var(--border-highlight);`

---

## 3. PWA Layout & Dual-Mode Ecosystem Shell Architecture

The application functions as a single installable PWA with two fluidly switchable environments (`Public Portfolio` and `Admin Shell`), backed by in-memory **Excalibur Tri-Modal Bio-Auth** for sensitive destructive/financial admin writes.

### 3.1 Public Portfolio (Client-Facing)
* **Sticky Glassmorphic Header:** Invisioned Marketing emblem + Camelot-OS crown crest, smooth anchor navigation (`Overview`, `Skills`, `Projects`, `Experience`, `Contact`), and 1-click **Admin Shell** switch.
* **Split Hero Section:** Live interactive Three.js 3D Avatar Knight centerpiece (Left) + Bio, specialization, and primary CTAs (Right), anchored by a full-width 4-metric credibility strip below.
* **About & Skills:** Data-driven skill cards with progress bars and tabular proficiency scores (e.g., 98% Agentic AI Orchestration, 96% TypeScript & React PWA).
* **Project Gallery:** Category-filterable 2–3 column responsive CSS Grid with hover reveal overlays and a `BrandedModalFrame` case-study lightbox.
* **Experience / Resume:** Editorial vertical timeline with roles, organizations, and measurable outcomes.
* **Contact Form:** Server-validated intake (`POST /api/portfolio/contact`) flowing directly into Admin Leads with a SHA-256 provenance receipt.

### 3.2 Admin Dashboard (Ecosystem Shell)
* **Layout:** Obsidian Spire Sidebar (Left, collapsible mobile drawer) + 3-Zone Top Bar (Header with **Public Portfolio** preview button, Node Passport, Excalibur Command) + Main Content Area.
* **Overview & Analytics:** 4 KPI cards (`Active Projects`, `Monthly Visitors`, `Settled Revenue`, `Inbound Leads`), interactive **SVG Donut Chart** (project allocation), interactive **SVG Bar Chart** (6-month visitors & revenue), and live **Recent Activity Feed**.
* **Payments Ledger:** Data table with `Stripe` / `PayPal` providers, explicit `Success` / `Pending` / `Failed` statuses, invoice creation, and Excalibur Bio-Auth-gated status settlement (`PATCH /api/portfolio/payments/:id`).
* **Project Management (CRUD):** Full Create, Read, Update, Delete interface (`POST/PUT/DELETE /api/portfolio/projects`) with curated artwork presets or custom cover URLs, tag management, live status control, and Bio-Auth-guarded deletion.
* **User / Lead Management:** Live client & contact-form lead inbox with initials avatars, project inquiry context, and status workflow (`New` → `Qualified` → `Contacted` → `Converted`).

---

## 4. Server-Side Insert (SSI) & Templating Strategy

### 4.1 Component Architecture & SSI JSON Schema
All showcase cards and dashboard widgets consume server-authoritative JSON payloads matching the blueprint schema:

```json
{
  "id": "proj_001",
  "title": "Camelot-OS Sovereign Spire",
  "subtitle": "Agentic Operating System & Dual-Mode PWA",
  "imageUrl": "/assets/portfolio-sovereign-os.jpg",
  "tags": ["Agentic AI", "WebGL", "PWA"],
  "status": "Active"
}
```

Live SSI slot endpoints (`GET /api/ssi/slots/project-cards`, `GET /api/ssi/slots/skills-matrix`, `GET /api/ssi/slots/kpi-overview`) return both structured JSON payloads and safely HTML-escaped semantic HTML fragments (`aria-live="polite"`) ready for SSR/HTMX/SSI host insertion.

### 4.2 The PWA App Shell Model
* **Static Shell:** Precached via `vite-plugin-pwa` Workbox (`maximumFileSizeToCacheInBytes: 5 MiB`), delivering instant repeat loads.
* **Dynamic Projection:** Hydrated via `GET /api/ecosystem/snapshot` and live Server-Sent Events (`GET /api/events/stream`).
* **Offline Resilience:** Cached snapshot fallback (`camelot_ecosystem_snapshot_v10`), skeleton loaders during hydration, and fail-closed offline indicators for write operations.

---

## 5. Governance, Exclusivity & Security Guardrails
* **Excalibur Command Center Exclusivity:** Defense Grid Console, Authority Gate (Tri-Modal Bio-Auth), and Merlin's Forge remain strictly scoped inside Excalibur Command Center.
* **Step-Up Protection:** Destructive project deletions (`DELETE /api/portfolio/projects/:id`) and payment status settlements (`PATCH /api/portfolio/payments/:id`) require an active in-memory Excalibur Sovereign Lease (`X-Camelot-Lease-ID` / `Authorization: Bearer`).
* **Standardized Chrome:** Every workspace header uses `WorkspaceHeaderBanner` and every modal dialog uses `BrandedModalFrame`.
* **Cryptographic Provenance:** Every portfolio, lead, payment, and SSI write appends a SHA-256 hash-chained receipt verifiable at `GET /api/ledger/verify`.
