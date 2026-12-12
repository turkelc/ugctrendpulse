export const EMAIL_SIGNUP_CARD_INDEX = 11;

export function shouldTriggerEmailSignup(entry: Pick<IntersectionObserverEntry, "isIntersecting" | "intersectionRatio">) {
  return entry.isIntersecting && entry.intersectionRatio >= 0.5;
}