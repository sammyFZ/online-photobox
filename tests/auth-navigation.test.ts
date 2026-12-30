import { describe, expect, it } from "vitest";
import { buildLoginHref, sanitizeNextPath } from "@/lib/history/formatters";
import {
  mapSupabaseUserToProfile,
  useAuthStore,
} from "@/stores/useAuthStore";

describe("Auth navigation helpers & client auth cache", () => {
  it("buildLoginHref menyertakan ?next= untuk halaman selain /login dan /register", () => {
    expect(buildLoginHref("/")).toBe("/login?next=%2F");
    expect(buildLoginHref("/create")).toBe("/login?next=%2Fcreate");
    expect(
      buildLoginHref("/studio/solo", "?grid=2x2&frame=classic-pink"),
    ).toBe("/login?next=%2Fstudio%2Fsolo%3Fgrid%3D2x2%26frame%3Dclassic-pink");
    expect(buildLoginHref("/templates", "category=Sakura")).toBe(
      "/login?next=%2Ftemplates%3Fcategory%3DSakura",
    );
  });

  it("buildLoginHref mencegah loop redirect dari /login dan /register", () => {
    expect(buildLoginHref("/login")).toBe("/login");
    expect(buildLoginHref("/register")).toBe("/login");
    expect(buildLoginHref("/login", "?next=%2Fhistory")).toBe("/login");
    expect(buildLoginHref(null)).toBe("/login");
  });

  it("sanitizeNextPath dengan fallback '/' (default baru AuthForm) menolak open redirect", () => {
    expect(sanitizeNextPath(null, "/")).toBe("/");
    expect(sanitizeNextPath("", "/")).toBe("/");
    expect(sanitizeNextPath("https://evil.com", "/")).toBe("/");
    expect(sanitizeNextPath("//evil.com/phish", "/")).toBe("/");
    expect(sanitizeNextPath("/history", "/")).toBe("/history");
  });

  it("mapSupabaseUserToProfile dan useAuthStore menyimpan & membersihkan cache dengan benar", () => {
    const profile = mapSupabaseUserToProfile({
      id: "user-123",
      email: "sammy@example.com",
      user_metadata: {
        full_name: "Sammy Zebua",
        avatar_url: "https://example.com/avatar.png",
      },
    });

    expect(profile).toEqual({
      id: "user-123",
      email: "sammy@example.com",
      displayName: "Sammy Zebua",
      avatarUrl: "https://example.com/avatar.png",
    });

    useAuthStore.getState().setUser(profile);
    expect(useAuthStore.getState().hydrated).toBe(true);
    expect(useAuthStore.getState().user).toEqual(profile);

    useAuthStore.getState().clearUser();
    expect(useAuthStore.getState().hydrated).toBe(true);
    expect(useAuthStore.getState().user).toBeNull();
  });
});
