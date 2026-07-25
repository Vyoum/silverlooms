export const CART_SESSION_COOKIE = "silverlooms_cart_session";
export const CART_FALLBACK_COOKIE = "silverlooms_cart_data";

export const FIRST_ORDER_PROMO_CODE = "FIRST10" as const;

export const PROMO_CODES = {
  FIRST10: {
    type: "percent" as const,
    value: 10,
    label: "10% off first order",
  },
  SILVER10: { type: "percent" as const, value: 10, label: "10% off" },
  WELCOME500: { type: "flat" as const, value: 500, label: "₹500 off" },
} as const;

export type PromoCode = keyof typeof PROMO_CODES;
