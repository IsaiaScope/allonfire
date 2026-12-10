import { I18N } from "@allonfire/core/features/i18n/constants/locales";
import { aofManifest } from "@allonfire/core/features/next/metadata/utils/aof-manifest";
import { JAPAN_IMAGE_COLOR } from "@allonfire/design/designs/japan/image-colors";
import { metadataText } from "@/features/metadata/utils/page-information";
import { BACK_OFFICE } from "@/shared/constants/back-office";

const manifest = () =>
  aofManifest({
    description: metadataText(I18N.DEFAULT_LANGUAGE)("description"),
    name: BACK_OFFICE.name,
    schemeColors: JAPAN_IMAGE_COLOR,
  });

export default manifest;
