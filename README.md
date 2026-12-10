# KHANG-OS Portfolio

Interactive retro CRT operating-system portfolio for **Khang Pham** (3rd-year Computer Science student), rebuilt from scratch with Astro, Vanilla Three.js, GSAP, Tailwind CSS v4, and PostHog behavioral analytics.

**Live:** [Cloudflare Workers](https://portfolio.phamnguyenphuckhang0710.workers.dev/) — https://portfolio.phamnguyenphuckhang0710.workers.dev/

## Key Features

- **Desktop CRT OS (`/`)**: Boot sequence on initial load / reload, interactive 3D WebGL wireframe + `</>` particle globe, wandering SVG route emblems that morph 3,000 particles onto strokes on focus, 6 switchable CRT phosphor themes, Web Audio API retro click/boot FX, and `⌘K` command palette.
- **Projects Room (`/projects`)**: 3-mode WebGL showcase (`Sphere`, 3-project `Index`, diagonal `Gallery`) plus a quick `ALL 03 · GRID` overview modal highlighting **ERP for Software Company**, **DrowsyAlert**, and **BreakBuddy**.
- **Git-Branch Résumé (`/experience`)**: Horizontal commit timeline (`main`, `feat/ai-cv`, `feat/fullstack`) with drag/wheel scrubbing and an interactive dot-matrix particle year backdrop.
- **Profile & 3D Workflow (`/profile`)**: Bayer-dithered capability cards with cursor color spotlight, hybrid wireframe + 1,800-particle morph isometric cube (`01 → 02 → 03`), and branch-filtered project cards.
- **Extras & Mobile Gate**: Built-in `320×200` pixel Snake CRT cartridge (`/snake`), plus an offline-style `503 // MOBILE` CRT Dino runner gate on iOS/mobile viewports (`< 768px`) without loading desktop 3D bundles.

## Credits & Inspiration

- **Original Design & Concept**: UI layout, retro CRT operating-system metaphor, git-branch résumé timeline, and interactive 3D presentation are inspired by **[Eddy Naboulet](https://eddy-naboulet.dev)** (`EDDY-OS`).
- All code in this repository was written cleanly from scratch for learning and personal portfolio use, with personal academic/project data and custom telemetry.

## Tech Stack

- **Core**: [Astro](https://astro.build) (`@astrojs/check` + TypeScript strict) with `@astrojs/cloudflare` adapter
- **3D & Shaders**: Vanilla [Three.js](https://threejs.org) + custom 4×4 Bayer CRT dither canvas renderer
- **Motion & FX**: [GSAP](https://gsap.com) + ScrollTrigger, Web Audio API retro synth, CRT scanline/noise overlays
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com) with 6 switchable CRT themes (`Phosphor`, `Candy`, `Sorbet`, `Lagoon`, `Marshmallow`, `Neon`)
- **Analytics**: Lazy-loaded [PostHog](https://posthog.com) SDK tracking:
  - `scroll_depth_reached` (`25%`, `50%`, `75%`, `100%`)
  - `branch_nav_clicked` (desktop corners, git-branch commit nodes, workflow steps, project view modes)
  - `project_section_time_spent` (per-project dwell time)
  - `project_link_clicked` (outbound GitHub/project links)

## Setup & Commands

```sh
pnpm install
cp .env.example .env   # optional: add PUBLIC_POSTHOG_KEY
pnpm dev               # start local dev server at http://localhost:4321
pnpm check             # run Astro & TypeScript strict checks
pnpm build             # build to ./dist/ (Cloudflare Workers output)
pnpm preview           # build + run wrangler dev locally
pnpm deploy            # build + wrangler deploy to Cloudflare Workers
```

## Customizing Content & Images

- **Personal Info & SEO**: `src/data/owner.ts`
- **Projects & Experience Timeline**: `src/data/experience.ts`
- **Profile Capabilities & Workflow**: `src/data/profile.ts`
- **Artwork & Icons**: `public/images/projects/*.svg` and `public/images/roles/*.svg`
