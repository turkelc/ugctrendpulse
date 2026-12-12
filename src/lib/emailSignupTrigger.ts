export const EMAIL_SIGNUP_CARD_INDEX = 11;
export const EMAIL_SIGNUP_SCROLL_BUFFER = 200;

export function shouldTriggerEmailSignup(cardBottom: number, isScrollingDown: boolean) {
  return isScrollingDown && cardBottom <= -EMAIL_SIGNUP_SCROLL_BUFFER;
}