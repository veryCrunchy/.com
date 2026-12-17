/**
 * Caption for a frame in a strip: "fr. 05 — Title", or just "fr. 05" when the photo has no
 * title. Most frames don't need one.
 */
export function useFrameCaption() {
  const { t } = useI18n();

  return (number: string, title?: string | null) =>
    title?.trim() ? t("photos.frameCaption", { number, title }) : t("photos.frameOnly", { number });
}
