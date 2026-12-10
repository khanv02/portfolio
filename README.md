# KHANG-OS Portfolio

Retro CRT operating-system portfolio for **Khang Pham** (3rd-year Computer Science student): Astro + Vanilla Three.js + GSAP + Tailwind CSS v4, with PostHog behavioral analytics.

**Deploy:** [https://portfolio.phamnguyenphuckhang0710.workers.dev/](https://portfolio.phamnguyenphuckhang0710.workers.dev/)

## Key Features

- **Desktop CRT OS (`/`)**: Boot sequence on load, interactive 3D WebGL wireframe + `</>` particle globe, SVG route emblems that morph 3,000 particles onto strokes on focus, 6 switchable CRT phosphor themes, Web Audio API retro FX, and a `⌘K` command palette.
- **Projects Room (`/projects`)**: 3-mode WebGL showcase (`Sphere`, `Index`, `Gallery`) with an overview modal covering **ERP for Software Company**, **DrowsyAlert**, and **BreakBuddy**.
- **Git-Branch Résumé (`/experience`)**: Horizontal commit timeline (`main`, `feat/ai-cv`, `feat/fullstack`) with drag/wheel scrubbing and a dot-matrix particle year backdrop.
- **Profile & 3D Workflow (`/profile`)**: Bayer-dithered capability cards, hybrid wireframe + 1,800-particle morph isometric cube, and branch-filtered project cards.
- **Extras & Mobile Gate**: `320×200` pixel Snake CRT cartridge (`/snake`), plus an offline-style `503 // MOBILE` CRT Dino runner on viewports `< 768px` that skips the desktop 3D bundles.

## Credits & Inspiration

Layout, CRT OS metaphor, git-branch résumé timeline, and interactive 3D presentation are inspired by **[Eddy Naboulet](https://eddy-naboulet.dev)** (`EDDY-OS`). All code here was written from scratch for learning and personal portfolio use, with personal academic/project data and custom telemetry.

## Tech Stack

- **Core**: [Astro](https://astro.build) (`@astrojs/check` + TypeScript strict) with the `@astrojs/cloudflare` adapter
- **3D & Shaders**: Vanilla [Three.js](https://threejs.org) + custom 4×4 Bayer CRT dither canvas renderer
- **Motion & FX**: [GSAP](https://gsap.com) + ScrollTrigger, Web Audio API retro synth, CRT scanline/noise overlays
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com) with 6 switchable CRT themes (`Phosphor`, `Candy`, `Sorbet`, `Lagoon`, `Marshmallow`, `Neon`)
- **Analytics**: Lazy-loaded [PostHog](https://posthog.com) SDK tracking `scroll_depth_reached`, `branch_nav_clicked`, `project_section_time_spent`, and `project_link_clicked`

## Setup & Commands

```sh
pnpm install
cp .env.example .env   # optional: add PUBLIC_POSTHOG_KEY
pnpm dev               # local dev server at http://localhost:4321
pnpm check             # Astro & TypeScript strict checks
pnpm build             # build to ./dist/ (Cloudflare Workers output)
pnpm preview           # build + wrangler dev locally
pnpm deploy            # build + wrangler deploy to Cloudflare Workers
```

## Customizing Content & Images

- **Personal Info & SEO**: `src/data/owner.ts`
- **Projects & Experience Timeline**: `src/data/experience.ts`
- **Profile Capabilities & Workflow**: `src/data/profile.ts`
- **Artwork & Icons**: `public/images/projects/*.svg` and `public/images/roles/*.svg`
