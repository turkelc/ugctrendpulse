import { describe, expect, it } from "vitest";
import { EMAIL_SIGNUP_CARD_INDEX, shouldTriggerEmailSignup } from "./emailSignupTrigger";

describe("email signup after the twelfth card", () => {
  it("targets the twelfth card, not an earlier card", () => {
    expect(EMAIL_SIGNUP_CARD_INDEX).toBe(12 - 1);
  });

  it("stays closed while the twelfth card is visible or has just left the screen", () => {
    expect(shouldTriggerEmailSignup(300, true)).toBe(false);
    expect(shouldTriggerEmailSignup(0, true)).toBe(false);
    expect(shouldTriggerEmailSignup(-199, true)).toBe(false);
  });

  it("opens after scrolling another 200 pixels past the twelfth card", () => {
    expect(shouldTriggerEmailSignup(-200, true)).toBe(true);
    expect(shouldTriggerEmailSignup(-400, true)).toBe(true);
  });

  it("does not open on upward scroll or without scrolling", () => {
    expect(shouldTriggerEmailSignup(-400, false)).toBe(false);
  });
});