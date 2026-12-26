import { describe, expect, it } from "vitest";
import {
  formatSessionCardTitle,
  formatSessionHeaderLabel,
  formatShortDateId,
  getExpiryBadgeMeta,
  sanitizeNextPath,
} from "@/lib/history/formatters";

describe("Batch 2 history & auth formatters", () => {
  it("mensanitasi parameter redirect next agar aman dari open redirect", () => {
    expect(sanitizeNextPath("/history")).toBe("/history");
    expect(sanitizeNextPath("/s/V1StGXR8_Z5jdH")).toBe("/s/V1StGXR8_Z5jdH");
    expect(sanitizeNextPath("https://evil.com")).toBe("/history");
    expect(sanitizeNextPath("//evil.com/phish")).toBe("/history");
    expect(sanitizeNextPath(null, "/create")).toBe("/create");
  });

  it("memformat tanggal ISO ke format ringkas Indonesia", () => {
    expect(formatShortDateId("2026-12-21T10:00:00.000Z")).toContain("Des 2026");
    expect(formatShortDateId("invalid-date")).toBe("Baru saja");
  });

  it("memetakan warna dan pesan badge sisa hari sesuai desain Figma 13:1770", () => {
    const safe = getExpiryBadgeMeta(6);
    expect(safe.tone).toBe("safe");
    expect(safe.label).toBe("SISA 6 HARI");

    const warning = getExpiryBadgeMeta(4);
    expect(warning.tone).toBe("warning");
    expect(warning.label).toBe("SISA 4 HARI");

    const urgent = getExpiryBadgeMeta(1);
    expect(urgent.tone).toBe("urgent");
    expect(urgent.label).toBe("SISA 1 HARI");
    expect(urgent.subtitleSuffix).toBe("Segera hapus besok");
  });

  it("memformat judul kartu dan header label sesi Duo & Solo", () => {
    expect(formatSessionCardTitle("classic-pink", 2, 2)).toBe("CLASSIC PINK 2×2");
    expect(formatSessionCardTitle("arcade-gold", 2, 3)).toBe("ARCADE GOLD 2×3");

    expect(
      formatSessionHeaderLabel({
        id: "V1StGXR8_Z5jdH",
        roomCode: "SNAP-7X9K",
        mode: "duo",
      }),
    ).toBe("#SNAP-7X9K • DUO");

    expect(
      formatSessionHeaderLabel({
        id: "V1StGXR8_Z5jdH",
        roomCode: null,
        mode: "solo",
      }),
    ).toBe("#V1STGX • SOLO");
  });
});
