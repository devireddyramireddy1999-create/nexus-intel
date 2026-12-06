// Renders the NEXUS logo (public/logo.svg) into every icon the app needs.
// Run with: node scripts/generate-icons.mjs
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";

const source = readFileSync(new URL("../public/logo.svg", import.meta.url), "utf8");

// Maskable (Android adaptive) icons are cropped to a circle: keep the mark inside the middle 80%.
const maskable = source.replace(
  '<g id="mark">',
  '<g id="mark" transform="translate(256 256) scale(0.78) translate(-256 -256)">',
);

const outputs = [
  ["public/icons/favicon.png", source, 32],
  ["public/icons/favicon-16.png", source, 16],
  ["public/icons/apple-touch-icon.png", source, 180],
  ["public/icons/icon-192.png", source, 192],
  ["public/icons/icon-512.png", source, 512],
  ["public/icons/icon-maskable-512.png", maskable, 512],
  // Older copies at the public root, kept in step.
  ["public/apple-touch-icon.png", source, 180],
  ["public/icon-192.png", source, 192],
  ["public/icon-512.png", source, 512],
];

for (const [file, svg, size] of outputs) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
  writeFileSync(new URL(`../${file}`, import.meta.url), png);
  console.log(`${file} (${size}px)`);
}
