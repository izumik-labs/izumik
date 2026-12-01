import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "izumik-labs",
    compatibilityDate: "2026-11-30",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@tanstack/react-start/server-entry",
    domains: ["izumik.com"],
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
  },
});
