// @module-tag unit
import { METADATA } from "../../../metadata/constants/metadata";
import { aofManifest } from "../utils/aof-manifest";

const manifest = aofManifest({
  description: "What it is",
  name: "Test App",
  schemeColors: {
    dark: { background: "#111111" },
    light: { background: "#fafafa" },
  },
});

describe("aofManifest", () => {
  it("opens installed in its own window (ADR 0025), at the root", () => {
    expect(manifest).toMatchObject({
      display: "standalone",
      id: METADATA.PATH.ROOT,
      scope: METADATA.PATH.ROOT,
      start_url: METADATA.PATH.ROOT,
    });
  });

  it("is named for the App, its splash on the light ground", () => {
    expect(manifest).toMatchObject({
      background_color: "#fafafa",
      description: "What it is",
      name: "Test App",
      short_name: "Test App",
    });
  });

  it("is themed with the dark ground, for Android's navigation bar", () => {
    expect(manifest).toMatchObject({
      color_scheme_dark: {
        background_color: "#111111",
        theme_color: "#111111",
      },
      theme_color: "#111111",
    });
  });

  it("lists the manifest icons", () => {
    expect(manifest.icons?.length).toBeGreaterThan(0);
  });
});
