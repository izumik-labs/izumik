import { createFileRoute } from "@tanstack/react-router";
import { AureliaCanvas } from "#/components/AureliaCanvas";
import { GITHUB_LINK, LAB_IDENTITY, RESEARCH_DOMAINS } from "#/data/research";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: LAB_IDENTITY.name },
      { name: "description", content: LAB_IDENTITY.description },
      { property: "og:title", content: LAB_IDENTITY.name },
      { property: "og:description", content: LAB_IDENTITY.description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: LAB_IDENTITY.name },
      { name: "twitter:description", content: LAB_IDENTITY.description },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#03050A] text-[#EDF4FC]">
      <AureliaCanvas blockSize={12} />

      <div className="pointer-events-none relative z-10 flex min-h-dvh flex-col justify-between p-6 sm:p-11">
        <header className="flex items-center justify-between gap-4">
          <span className="brand-shimmer pointer-events-auto text-xl font-medium tracking-[0.04em] sm:text-2xl">
            {LAB_IDENTITY.name}
          </span>

          <nav
            aria-label="External links"
            className="pointer-events-auto flex items-center text-xs tracking-wide text-[#7C90AB]"
          >
            <a
              href={GITHUB_LINK.href}
              target="_blank"
              rel="noreferrer noopener"
              className="transition-colors duration-200 hover:text-[#EDF4FC] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#8DC5F5]"
            >
              {GITHUB_LINK.label}
            </a>
          </nav>
        </header>

        <main className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-end">
          <div className="max-w-lg space-y-2">
            <h1 className="text-xl font-normal tracking-tight text-[#EDF4FC] sm:text-2xl">
              {LAB_IDENTITY.tagline}
            </h1>
            <p className="text-xs tracking-wide text-[#8599B5]">{RESEARCH_DOMAINS.join(" · ")}</p>
          </div>

          <span className="shrink-0 font-mono text-xs tracking-[0.06em] text-[#6E839E]">
            {LAB_IDENTITY.since}
          </span>
        </main>
      </div>
    </div>
  );
}
