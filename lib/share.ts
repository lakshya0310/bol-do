import type { Platform } from "./types";

export const platformName = (p: Platform) => (p === "x" ? "X" : "LinkedIn");

/** Opens the site's own post box with the text already in it. */
export const composeUrl = (p: Platform, text: string) =>
  p === "x"
    ? `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`
    : `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`;

/**
 * LinkedIn's phone app takes over the link above, drops the text and shows the feed.
 * The phone's share sheet does pass the text on. X's app reads its link, so it needs no sheet.
 */
export const needsShareSheet = (p: Platform, phone: boolean, canShare: boolean) => p === "linkedin" && phone && canShare;
