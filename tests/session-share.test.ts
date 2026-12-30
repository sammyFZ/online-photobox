import { describe, expect, it } from "vitest";
import {
  buildDownloadFilename,
  buildWhatsAppShareUrl,
  classifySessionError,
  formatDurationSec,
} from "@/lib/share/session-share";

describe("Batch 4A — session-share helpers (/s/[id])", () => {
  it("memformat durasi milidetik Dual-GIF ke detik dengan 1 angka desimal", () => {
    expect(formatDurationSec(4800)).toBe("4.8s");
    expect(formatDurationSec(2200)).toBe("2.2s");
    expect(formatDurationSec(5000)).toBe("5.0s");
    expect(formatDurationSec(0)).toBe("0.0s");
    expect(formatDurationSec(-100)).toBe("0.0s");
  });

  it("menghasilkan nama file unduhan bersih untuk strip, highlightGif, dan liveStripGif", () => {
    expect(buildDownloadFilename("V1StGXR8_Z5j", "strip")).toBe(
      "duosnap-V1StGXR8_Z5j-strip.png",
    );
    expect(buildDownloadFilename("V1StGXR8_Z5j", "highlightGif")).toBe(
      "duosnap-V1StGXR8_Z5j-highlight.gif",
    );
    expect(buildDownloadFilename("V1StGXR8_Z5j", "liveStripGif")).toBe(
      "duosnap-V1StGXR8_Z5j-live-strip.gif",
    );
    expect(buildDownloadFilename("../evil?id", "strip")).toBe(
      "duosnap-evilid-strip.png",
    );
  });

  it("membentuk tautan berbagi WhatsApp yang valid untuk mode solo dan duo", () => {
    const duoUrl = buildWhatsAppShareUrl({
      shareUrl: "https://duosnap.app/r/SNAP-7X9K",
      mode: "duo",
      frameName: "Arcade Gold",
    });
    expect(duoUrl.startsWith("https://wa.me/?text=")).toBe(true);
    const decodedDuo = decodeURIComponent(duoUrl.replace("https://wa.me/?text=", ""));
    expect(decodedDuo).toContain("bareng teman");
    expect(decodedDuo).toContain("Arcade Gold");
    expect(decodedDuo).toContain("https://duosnap.app/r/SNAP-7X9K");

    const soloUrl = buildWhatsAppShareUrl({
      shareUrl: "https://duosnap.app/s/abc12345",
      mode: "solo",
    });
    const decodedSolo = decodeURIComponent(soloUrl.replace("https://wa.me/?text=", ""));
    expect(decodedSolo).not.toContain("bareng teman");
    expect(decodedSolo).toContain("https://duosnap.app/s/abc12345");
  });

  it("memetakan HTTP 410, 404, dan 500 ke SessionLoadErrorKind yang tepat", () => {
    expect(classifySessionError(410)).toBe("expired");
    expect(classifySessionError(200, "SESSION_EXPIRED")).toBe("expired");
    expect(classifySessionError(404)).toBe("not_found");
    expect(classifySessionError(400, "VALIDATION_ERROR")).toBe("not_found");
    expect(classifySessionError(500, "INTERNAL_ERROR")).toBe("error");
  });
});
