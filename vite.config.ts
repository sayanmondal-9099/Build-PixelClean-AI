import { defineConfig } from "vite";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
const headers = Object.fromEntries(
  readFileSync("public/_headers", "utf8")
    .split("\n")
    .filter((l) => l.startsWith("  "))
    .map((l) => {
      const i = l.indexOf(":");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);
export default defineConfig({
  preview: { headers },
  plugins: [react(), tailwindcss()],
  worker: { format: "es" },
});
