import type { ReactNode } from "react";
import { HeadContent, Link, Scripts, createRootRoute } from "@tanstack/react-router";
import { LAB_IDENTITY } from "#/data/research";
import appCss from "#/styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#03050A" },
      { property: "og:site_name", content: LAB_IDENTITY.name },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  notFoundComponent: NotFoundView,
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="bg-[#03050A] text-[#EDF4FC]">
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function NotFoundView() {
  return (
    <main className="flex min-h-dvh flex-col items-start justify-between bg-[#03050A] p-6 text-[#EDF4FC] sm:p-11">
      <span className="brand-shimmer text-xl font-medium tracking-[0.04em] sm:text-2xl">
        {LAB_IDENTITY.name}
      </span>
      <div className="space-y-4">
        <p className="text-xs tracking-wide text-[#7C90AB]">404 · Not found</p>
        <h1 className="text-xl font-normal tracking-tight sm:text-2xl">
          Nothing resides at this depth.
        </h1>
        <Link
          to="/"
          className="inline-block border-b border-[#8DC5F5] pb-0.5 text-xs tracking-wide text-[#EDF4FC] transition-opacity hover:opacity-80"
        >
          Return to {LAB_IDENTITY.name}
        </Link>
      </div>
      <span className="font-mono text-xs tracking-[0.06em] text-[#6E839E]">
        {LAB_IDENTITY.since}
      </span>
    </main>
  );
}
