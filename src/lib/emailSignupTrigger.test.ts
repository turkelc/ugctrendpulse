import { describe, expect, it } from "vitest";
import { EMAIL_SIGNUP_CARD_INDEX, shouldTriggerEmailSignup } from "./emailSignupTrigger";

describe("email signup after the twelfth card", () => {
  it("targets the twelfth card, not an earlier card", () => {
    expect(EMAIL_SIGNUP_CARD_INDEX).toBe(12 - 1);
  });

  it("waits until at least half of the card is visible", () => {
    expect(shouldTriggerEmailSignup({ isIntersecting: true, intersectionRatio: 0.49 })).toBe(false);
    expect(shouldTriggerEmailSignup({ isIntersecting: true, intersectionRatio: 0.5 })).toBe(true);
    expect(shouldTriggerEmailSignup({ isIntersecting: false, intersectionRatio: 0 })).toBe(false);
  });
});