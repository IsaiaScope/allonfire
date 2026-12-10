import type { MetadataRoute } from "next";
import { I18N } from "../../../i18n/constants/locales";
import {
  type ColorScheme,
  METADATA,
} from "../../../metadata/constants/metadata";
import { AOFManifestIcons } from "../components/aof-icon-images";

/**
 * An App's web manifest. Only discovered at the app root, so it is not
 * localized: the default language. `display: "standalone"` (ADR 0025):
 * installed, the App opens in its own window, and Chrome, Edge and Android
 * offer their install dialog, which the Install hint's button opens.
 *
 * `theme_color` is the dark ground in both schemes: Chrome 153+ colours
 * Android's navigation bar from it. `color_scheme_dark` is the W3C draft's
 * dark override, which no browser reads yet and Next's type does not know.
 */
export const aofManifest = ({
  description,
  name,
  schemeColors,
}: {
  description: string;
  name: string;
  /** The App's ground in each scheme (its Design's image colours). */
  schemeColors: Record<ColorScheme, { background: string }>;
}): MetadataRoute.Manifest & {
  color_scheme_dark: { background_color: string; theme_color: string };
} => ({
  background_color: schemeColors[METADATA.COLOR_SCHEME.LIGHT].background,
  color_scheme_dark: {
    background_color: schemeColors[METADATA.COLOR_SCHEME.DARK].background,
    theme_color: schemeColors[METADATA.COLOR_SCHEME.DARK].background,
  },
  description,
  dir: "ltr",
  display: "standalone",
  icons: AOFManifestIcons(),
  id: METADATA.PATH.ROOT,
  lang: I18N.DEFAULT_LANGUAGE,
  name,
  scope: METADATA.PATH.ROOT,
  short_name: name,
  start_url: METADATA.PATH.ROOT,
  theme_color: schemeColors[METADATA.COLOR_SCHEME.DARK].background,
});
