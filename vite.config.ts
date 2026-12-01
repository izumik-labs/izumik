import { defineConfig, lazyPlugins } from "vite-plus";
import { cloudflare } from "@cloudflare/vite-plugin";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";

const isTest = Boolean(process.env.VITEST);

const config = defineConfig({
  fmt: {
    ignorePatterns: [".cloudflare/**", "src/routeTree.gen.ts"],
  },
  lint: {
    ignorePatterns: [".cloudflare/**"],
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(() =>
    isTest
      ? [tailwindcss(), viteReact()]
      : [
          cloudflare({ viteEnvironment: { name: "ssr" } }),
          tanstackStart({
            prerender: {
              enabled: true,
              crawlLinks: true,
              autoStaticPathsDiscovery: true,
            },
          }),
          tailwindcss(),
          viteReact(),
        ],
  ),
});

export default config;
