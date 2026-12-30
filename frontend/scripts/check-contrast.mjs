// WCAG 2.2 AA contrast gate for the SalonStudio token set (spec §2 / §14).
// Reads the SCSS single source of truth so the check cannot drift from the theme.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const scss = readFileSync(join(root, "src/styles/_variables.scss"), "utf8");
const globals = readFileSync(join(root, "src/app/globals.css"), "utf8");
const theme = readFileSync(join(root, "src/styles/theme.scss"), "utf8");

const tokens = new Map();
for (const match of scss.matchAll(/^\$([\w-]+):\s*(#[0-9A-Fa-f]{6});/gm)) {
  tokens.set(match[1], match[2]);
}

function luminance(hex) {
  const channels = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = channels.map((c) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function ratio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [label, foreground token, background token, minimum AA ratio]
const checks = [
  ["body text on background", "text", "background", 4.5],
  ["body text on surface", "text", "surface", 4.5],
  ["secondary text on background", "text-secondary", "background", 4.5],
  ["secondary text on surface", "text-secondary", "surface", 4.5],
  ["placeholder text on surface", "text-muted", "surface", 4.5],
  ["white on primary", "text-inverse", "primary", 4.5],
  ["white on primary hover", "text-inverse", "primary-hover", 4.5],
  ["primary link on surface", "primary", "surface", 4.5],
  ["primary text on soft", "primary", "primary-soft", 4.5],
  ["success text on surface", "success-text", "surface", 4.5],
  ["success text on soft", "success-text", "success-soft", 4.5],
  ["warning text on surface", "warning-text", "surface", 4.5],
  ["warning text on soft", "warning-text", "warning-soft", 4.5],
  ["error text on surface", "error-text", "surface", 4.5],
  ["error text on soft", "error-text", "error-soft", 4.5],
  ["info text on surface", "info-text", "surface", 4.5],
  ["info text on soft", "info-text", "info-soft", 4.5],
  ["white on solid error", "text-inverse", "error", 4.5],
  ["white on solid info", "text-inverse", "info", 4.5],
];

let failures = 0;
console.log("SalonStudio WCAG 2.2 AA contrast check\n");
for (const [label, fg, bg, minimum] of checks) {
  const fgHex = tokens.get(fg);
  const bgHex = tokens.get(bg);
  if (!fgHex || !bgHex) {
    console.log(`MISSING  ${label} (${fg} / ${bg})`);
    failures += 1;
    continue;
  }
  const value = ratio(fgHex, bgHex);
  const ok = value >= minimum;
  if (!ok) failures += 1;
  console.log(
    `${ok ? "PASS" : "FAIL"}  ${value.toFixed(2)}:1  ${label}  (${fgHex} on ${bgHex}, need ${minimum}:1)`,
  );
}

// Light theme only in R1: no dark-mode media query and explicit light scheme.
const hasDarkQuery = [globals, theme, scss].some((text) =>
  text.includes("prefers-color-scheme"),
);
const hasLightScheme = scss.includes("color-scheme: light");
if (hasDarkQuery) {
  console.log("FAIL  dark theme media query present (R1 is light-only)");
  failures += 1;
} else {
  console.log("PASS  no dark theme media query (R1 is light-only)");
}
if (!hasLightScheme) {
  console.log("FAIL  color-scheme: light not declared");
  failures += 1;
} else {
  console.log("PASS  color-scheme: light declared");
}

console.log(`\n${failures === 0 ? "All checks passed." : `${failures} check(s) failed.`}`);
process.exit(failures === 0 ? 0 : 1);
