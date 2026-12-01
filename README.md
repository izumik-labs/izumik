# Izumik Labs.

Official website for **Izumik Labs.** — an independent AI research laboratory exploring personal agents, agent infrastructure, and AI models.

Live at [izumik.com](https://izumik.com).

## Overview

The homepage renders an autonomous, continuous mathematical **Moon Jellyfish (_Aurelia aurita_)** colony network quantized onto a `12px` architectural glass-block grid in the **Caerula Opal** palette:

- Procedural 2D canvas field (`src/lib/aurelia-field.ts`) with dynamic proximity filaments and directional traveling light waves.
- Click anywhere on the canvas to spawn a new Moon Jellyfish (up to 10 active; older offspring symmetrically fade out at capacity).
- Full `prefers-reduced-motion` support and SSR/static prerendering.

## Tech Stack

- **Framework**: [React 19](https://react.dev/) + [TanStack Start](https://tanstack.com/start) + TypeScript
- **Toolchain**: [Vite+](https://viteplus.dev/) (`vp` — Rolldown bundler, Oxlint, Oxfmt, Vitest)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/)
- **Hosting**: [Cloudflare Workers](https://workers.cloudflare.com/) via the [`cf` CLI](https://developers.cloudflare.com/cf/) and typed `cloudflare.config.ts`

## Development

```bash
pnpm install
pnpm dev
```

### Checks & Tests

```bash
pnpm check   # formatting, lint, and type-checking (vp check)
pnpm test    # unit tests (vp test run)
```

### Build & Deploy

```bash
pnpm cf:build
pnpm cf:deploy
```

## Project Structure

```text
public/
  _headers                  Immutable caching headers for /assets/*
  favicon.svg               6x6 Caerula Opal Moon Jellyfish mosaic icon
src/
  components/
    AureliaCanvas.tsx       Canvas lifecycle, resize & reduced-motion bridge
  data/
    research.ts             Lab identity, research domains, and links
  lib/
    aurelia-field.ts        Moon Jellyfish colony simulation & renderer
    aurelia-field.test.ts   Unit tests for color, network edges, waves, eviction
  routes/
    __root.tsx              Document shell, metadata, and 404 view
    index.tsx               Homepage layout
  styles.css                Theme tokens & monochrome metallic brand shimmer
cloudflare.config.ts        Typed Cloudflare Workers & custom domain config
```
