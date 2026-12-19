/**
 * CalPal design system for the web: 13 styles x 8 accents, Light / Dark / System.
 * Values mirror calai/Nurture/Core/DesignSystem/DesignStyle.swift.
 */

type Pair = readonly [light: string, dark: string];

interface StyleColors {
  bg: Pair;
  top?: Pair;
  surface: Pair;
  section: Pair;
  muted: Pair;
  text: Pair;
  secondary: Pair;
  brand: Pair;
  brandSoft: Pair;
  onAccent: Pair;
  line?: Pair;
}

export interface StyleDef {
  id: StyleId;
  name: string;
  description: string;
  /** Forced colour scheme, if the style only works one way. */
  scheme?: "dark";
  font: "sans" | "mono" | "serif" | "rounded";
  /** Corner radius multiplier (1 = default). */
  radius: number;
  /** Card treatment. */
  card: "soft" | "flat" | "raised" | "glass" | "hard" | "glow";
  colors: StyleColors;
}

export const STYLE_IDS = [
  "classic",
  "minimal",
  "neumorphism",
  "glass",
  "clay",
  "neoPop",
  "neon",
  "brutalism",
  "cyberpunk",
  "terminal",
  "retro",
  "paper",
  "aurora",
] as const;
export type StyleId = (typeof STYLE_IDS)[number];

export const STYLES: Record<StyleId, StyleDef> = {
  classic: {
    id: "classic",
    name: "Classic",
    description: "White page, soft grey cards, calm colours.",
    font: "sans",
    radius: 1,
    card: "soft",
    colors: {
      bg: ["#FFFFFF", "#000000"],
      surface: ["#F5F5F7", "#1C1C1E"],
      section: ["#FFFFFF", "#000000"],
      muted: ["#E9E9EC", "#2C2C2F"],
      text: ["#1A1A1C", "#F2F2F3"],
      secondary: ["#6E6E73", "#9B9BA1"],
      brand: ["#1E4D3B", "#8CC7A6"],
      brandSoft: ["#E3EEE7", "#22302A"],
      onAccent: ["#FFFFFF", "#0F1A14"],
      line: ["#1A1A1C", "#FFFFFF"],
    },
  },
  minimal: {
    id: "minimal",
    name: "Minimal",
    description: "Flat, thin borders, nothing extra. The default.",
    font: "sans",
    radius: 0.6,
    card: "flat",
    colors: {
      bg: ["#FAFAFA", "#09090B"],
      surface: ["#FFFFFF", "#111113"],
      section: ["#FFFFFF", "#111113"],
      muted: ["#F4F4F5", "#1C1C1F"],
      text: ["#0A0A0A", "#FAFAFA"],
      secondary: ["#737373", "#A1A1AA"],
      brand: ["#0A0A0A", "#FAFAFA"],
      brandSoft: ["#F4F4F5", "#18181B"],
      onAccent: ["#FFFFFF", "#000000"],
    },
  },
  neumorphism: {
    id: "neumorphism",
    name: "Neumorphism",
    description: "Soft cards pressed out of the page.",
    font: "sans",
    radius: 1,
    card: "raised",
    colors: {
      bg: ["#E4E9F0", "#2B2F36"],
      surface: ["#E4E9F0", "#2B2F36"],
      section: ["#E4E9F0", "#2B2F36"],
      muted: ["#D8DEE7", "#33383F"],
      text: ["#2E3440", "#E5E9F0"],
      secondary: ["#6B7686", "#9AA4B2"],
      brand: ["#E8622C", "#FF8A50"],
      brandSoft: ["#D8DEE7", "#33383F"],
      onAccent: ["#FFFFFF", "#0B0D12"],
    },
  },
  glass: {
    id: "glass",
    name: "Glass",
    description: "Frosted cards over a colourful glow.",
    font: "sans",
    radius: 1,
    card: "glass",
    colors: {
      bg: ["#EDE7FF", "#120F24"],
      top: ["#DDF5EA", "#0B1E17"],
      surface: ["#FFFFFF", "#1E1B2E"],
      section: ["#FFFFFF", "#1E1B2E"],
      muted: ["#F1EEFA", "#2A2640"],
      text: ["#1B1A2E", "#F4F3FF"],
      secondary: ["#5F5B7A", "#A9A5C6"],
      brand: ["#1B1A2E", "#F4F3FF"],
      brandSoft: ["#F1EEFA", "#2A2640"],
      onAccent: ["#FFFFFF", "#120F24"],
      line: ["#FFFFFF", "#FFFFFF"],
    },
  },
  clay: {
    id: "clay",
    name: "Clay",
    description: "Puffy pastel cards, rounded and playful.",
    font: "rounded",
    radius: 1.3,
    card: "raised",
    colors: {
      bg: ["#F6F0FF", "#1E1A2B"],
      surface: ["#FFFFFF", "#2A2540"],
      section: ["#EFE6FF", "#251F36"],
      muted: ["#EDE4FF", "#342D4D"],
      text: ["#2D2346", "#F1ECFF"],
      secondary: ["#7A6E99", "#A89FC4"],
      brand: ["#7C5CFF", "#A48BFF"],
      brandSoft: ["#EDE4FF", "#342D4D"],
      onAccent: ["#FFFFFF", "#120E1F"],
    },
  },
  neoPop: {
    id: "neoPop",
    name: "Neo-Pop",
    description: "Bold borders, hard shadows, loud orange.",
    font: "sans",
    radius: 0.45,
    card: "hard",
    colors: {
      bg: ["#FFF4D6", "#0E0E0E"],
      surface: ["#FFFFFF", "#1A1A1A"],
      section: ["#FFE9A8", "#141414"],
      muted: ["#FFF0C2", "#262626"],
      text: ["#111111", "#F5F5F5"],
      secondary: ["#4A4A4A", "#BDBDBD"],
      brand: ["#FF5A1F", "#FF7A45"],
      brandSoft: ["#FFE3D6", "#3A1E12"],
      onAccent: ["#FFFFFF", "#000000"],
    },
  },
  neon: {
    id: "neon",
    name: "Neon",
    description: "Dark mode with glowing edges.",
    scheme: "dark",
    font: "sans",
    radius: 1,
    card: "glow",
    colors: {
      bg: ["#05050A", "#05050A"],
      top: ["#0B0B18", "#0B0B18"],
      surface: ["#0E0E1A", "#0E0E1A"],
      section: ["#09091A", "#09091A"],
      muted: ["#1A1A2E", "#1A1A2E"],
      text: ["#F5F7FF", "#F5F7FF"],
      secondary: ["#8B8FB5", "#8B8FB5"],
      brand: ["#C8FF00", "#C8FF00"],
      brandSoft: ["#232B0A", "#232B0A"],
      onAccent: ["#000000", "#000000"],
      line: ["#C8FF00", "#C8FF00"],
    },
  },
  brutalism: {
    id: "brutalism",
    name: "Brutalism",
    description: "Raw and stark: square boxes, thick black lines.",
    font: "sans",
    radius: 0,
    card: "hard",
    colors: {
      bg: ["#F2F2F2", "#0A0A0A"],
      surface: ["#FFFFFF", "#111111"],
      section: ["#F2F2F2", "#0A0A0A"],
      muted: ["#E5E5E5", "#262626"],
      text: ["#000000", "#FFFFFF"],
      secondary: ["#333333", "#CCCCCC"],
      brand: ["#1A1AFF", "#FFE600"],
      brandSoft: ["#E0E0FF", "#3A3500"],
      onAccent: ["#FFFFFF", "#000000"],
    },
  },
  cyberpunk: {
    id: "cyberpunk",
    name: "Cyberpunk",
    description: "Night city: electric yellow, hot pink, sharp corners.",
    scheme: "dark",
    font: "sans",
    radius: 0.2,
    card: "glow",
    colors: {
      bg: ["#0D0221", "#0D0221"],
      top: ["#1A0B3D", "#1A0B3D"],
      surface: ["#140A2E", "#140A2E"],
      section: ["#0F0526", "#0F0526"],
      muted: ["#26124F", "#26124F"],
      text: ["#F8F8FF", "#F8F8FF"],
      secondary: ["#A08CCF", "#A08CCF"],
      brand: ["#FCEE0A", "#FCEE0A"],
      brandSoft: ["#3A3510", "#3A3510"],
      onAccent: ["#000000", "#000000"],
      line: ["#FF2A6D", "#FF2A6D"],
    },
  },
  terminal: {
    id: "terminal",
    name: "Terminal",
    description: "Green text on black, like an old computer.",
    scheme: "dark",
    font: "mono",
    radius: 0.15,
    card: "flat",
    colors: {
      bg: ["#000000", "#000000"],
      surface: ["#040A05", "#040A05"],
      section: ["#000000", "#000000"],
      muted: ["#0A1A0D", "#0A1A0D"],
      text: ["#33FF66", "#33FF66"],
      secondary: ["#1F9E45", "#1F9E45"],
      brand: ["#33FF66", "#33FF66"],
      brandSoft: ["#0A220F", "#0A220F"],
      onAccent: ["#000000", "#000000"],
    },
  },
  retro: {
    id: "retro",
    name: "Retro 70s",
    description: "Warm 70s cream, burnt orange and rounded type.",
    font: "rounded",
    radius: 1.15,
    card: "hard",
    colors: {
      bg: ["#F5E6C8", "#2A1F14"],
      surface: ["#FFF4DF", "#3A2B1C"],
      section: ["#EFD9B0", "#241A10"],
      muted: ["#EAD3A8", "#4A3826"],
      text: ["#3B2412", "#F5E6C8"],
      secondary: ["#8A6A4A", "#C9A97F"],
      brand: ["#D9541E", "#F08A4B"],
      brandSoft: ["#F6D5BC", "#4A2A18"],
      onAccent: ["#FFFFFF", "#1A1008"],
    },
  },
  paper: {
    id: "paper",
    name: "Paper",
    description: "Quiet editorial pages with serif type.",
    font: "serif",
    radius: 0.3,
    card: "flat",
    colors: {
      bg: ["#FAF7F0", "#1A1917"],
      surface: ["#FFFDF8", "#23211E"],
      section: ["#F3EEE3", "#151412"],
      muted: ["#EFE9DC", "#2E2B27"],
      text: ["#1F1B16", "#EDE8DF"],
      secondary: ["#6F675B", "#A39C90"],
      brand: ["#1F1B16", "#EDE8DF"],
      brandSoft: ["#EFE9DC", "#2E2B27"],
      onAccent: ["#FFFDF8", "#1A1917"],
    },
  },
  aurora: {
    id: "aurora",
    name: "Aurora",
    description: "Northern-lights glow behind soft glass.",
    font: "sans",
    radius: 1,
    card: "glass",
    colors: {
      bg: ["#F4F7FF", "#070B18"],
      top: ["#E6FBF6", "#041A1C"],
      surface: ["#FFFFFF", "#141A2E"],
      section: ["#FFFFFF", "#141A2E"],
      muted: ["#EEF0FB", "#222A44"],
      text: ["#141A33", "#EEF2FF"],
      secondary: ["#5B6382", "#9DA6C8"],
      brand: ["#6D5DFC", "#8B7CFF"],
      brandSoft: ["#EAE7FF", "#252050"],
      onAccent: ["#FFFFFF", "#070B18"],
      line: ["#FFFFFF", "#FFFFFF"],
    },
  },
};

export const ACCENT_IDS = [
  "ocean",
  "volt",
  "forest",
  "tangerine",
  "coral",
  "lime",
  "berry",
  "violet",
  "mono",
] as const;
export type AccentId = (typeof ACCENT_IDS)[number];

export const ACCENTS: Record<AccentId, { name: string; color?: Pair; on?: Pair }> = {
  ocean: { name: "Ocean", color: ["#2563EB", "#60A5FA"], on: ["#FFFFFF", "#0B1220"] },
  volt: { name: "Volt", color: ["#111216", "#C6F432"], on: ["#C6F432", "#000000"] },
  forest: { name: "Forest", color: ["#1E4D3B", "#8CC7A6"], on: ["#FFFFFF", "#0F1A14"] },
  tangerine: { name: "Tangerine", color: ["#EE5A1C", "#FF7A3D"], on: ["#FFFFFF", "#000000"] },
  coral: { name: "Coral", color: ["#E8484A", "#FF6B6B"], on: ["#FFFFFF", "#000000"] },
  lime: { name: "Lime", color: ["#84CC16", "#C8FF00"], on: ["#000000", "#000000"] },
  berry: { name: "Berry", color: ["#D6336C", "#F06595"], on: ["#FFFFFF", "#000000"] },
  violet: { name: "Violet", color: ["#6D4AFF", "#9D8CFF"], on: ["#FFFFFF", "#000000"] },
  mono: { name: "Mono" },
};

export const DEFAULT_STYLE: StyleId = "minimal";
export const DEFAULT_ACCENT: AccentId = "ocean";
export type SchemeChoice = "light" | "dark" | "system";

const FONTS = {
  sans: 'ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif',
  mono: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  serif: 'ui-serif, "New York", Georgia, "Times New Roman", serif',
  rounded: 'ui-rounded, "SF Pro Rounded", ui-sans-serif, system-ui, sans-serif',
} as const;

function vars(style: StyleDef, accent: AccentId, i: 0 | 1): string {
  const c = style.colors;
  const a = ACCENTS[accent];
  const useAccent = style.id !== "terminal" && a.color;
  const brand = useAccent && a.color ? a.color[i] : accent === "mono" ? c.text[i] : c.brand[i];
  const onBrand = useAccent && a.on ? a.on[i] : c.onAccent[i];
  return [
    `--bg:${c.bg[i]}`,
    `--bg-top:${(c.top ?? c.bg)[i]}`,
    `--surface:${c.surface[i]}`,
    `--section:${c.section[i]}`,
    `--muted:${c.muted[i]}`,
    `--text:${c.text[i]}`,
    `--text-2:${c.secondary[i]}`,
    `--brand:${brand}`,
    `--brand-soft:color-mix(in srgb, ${brand} 14%, ${c.surface[i]})`,
    `--on-brand:${onBrand}`,
    `--line:${(c.line ?? c.text)[i]}`,
  ].join(";");
}

/**
 * CSS for every style x accent, selected by data attributes on <html>:
 * data-style, data-accent, data-scheme (light | dark | system).
 */
export function themeCss(): string {
  const out: string[] = [];
  for (const id of STYLE_IDS) {
    const s = STYLES[id];
    const base = `[data-style="${id}"]`;
    out.push(
      `${base}{--font:${FONTS[s.font]};--radius:${(12 * s.radius).toFixed(1)}px;--card:${s.card}}`,
    );
    for (const accent of ACCENT_IDS) {
      const sel = `${base}[data-accent="${accent}"]`;
      if (s.scheme === "dark") {
        out.push(`${sel}{${vars(s, accent, 1)};color-scheme:dark}`);
        continue;
      }
      out.push(`${sel}[data-scheme="light"]{${vars(s, accent, 0)};color-scheme:light}`);
      out.push(`${sel}[data-scheme="dark"]{${vars(s, accent, 1)};color-scheme:dark}`);
      out.push(`${sel}[data-scheme="system"]{${vars(s, accent, 0)};color-scheme:light}`);
      out.push(
        `@media (prefers-color-scheme: dark){${sel}[data-scheme="system"]{${vars(s, accent, 1)};color-scheme:dark}}`,
      );
    }
  }
  return out.join("\n");
}
