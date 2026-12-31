import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DUOSNAP_COLORS } from "@/lib/constants/design-tokens";

describe("DuoSnap scaffolding & design tokens", () => {
  it("defines the core Sakura 16-Bit Arcade palette from DESIGN.md", () => {
    expect(DUOSNAP_COLORS.primary).toBe("#D41E6C");
    expect(DUOSNAP_COLORS.surface).toBe("#FFF5F8");
    expect(DUOSNAP_COLORS.onSurface).toBe("#2A121F");
    expect(DUOSNAP_COLORS.secondary).toBe("#FFE066");
    expect(DUOSNAP_COLORS.tertiary).toBe("#137A4B");
    expect(DUOSNAP_COLORS.error).toBe("#D92638");
  });

  it("includes required pixel utility classes in globals.css", () => {
    const cssPath = path.resolve(process.cwd(), "src/app/globals.css");
    const css = fs.readFileSync(cssPath, "utf8");

    expect(css).toContain(".bg-pixel-dots");
    expect(css).toContain(".bg-pixel-checker");
    expect(css).toContain(".shadow-pixel-sm");
    expect(css).toContain(".shadow-pixel-md");
    expect(css).toContain(".shadow-pixel-lg");
    expect(css).toContain(".shadow-pixel-pink");
    expect(css).toContain(".btn-arcade");
    expect(css).toContain(".btn-arcade-ghost");
    expect(css).toContain(".type-display");
    expect(css).toContain(".type-label");
    expect(css).toContain(".type-mono");
    expect(css).toContain("prefers-reduced-motion");
  });

  it("normalizes all pixel SVG icons to a single 24x24 filled grid", () => {
    const iconsDir = path.resolve(process.cwd(), "public/icons/pixel");
    const files = fs
      .readdirSync(iconsDir)
      .filter((name) => name.endsWith(".svg"));

    expect(files.length).toBeGreaterThanOrEqual(26);

    for (const file of files) {
      const svg = fs.readFileSync(path.join(iconsDir, file), "utf8");
      expect(svg, `${file} must use viewBox="0 0 24 24"`).toContain(
        'viewBox="0 0 24 24"',
      );
      expect(svg, `${file} must not use stroked wireframe paths`).not.toMatch(
        /\bstroke=/,
      );
    }
  });
});
