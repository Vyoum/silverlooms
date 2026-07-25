"use server";

import { revalidatePath } from "next/cache";
import type { CartState } from "@/lib/types/cart";
import {
  FIRST_ORDER_PROMO_CODE,
  PROMO_CODES,
  type PromoCode,
} from "./lib/constants";
import {
  addToCart,
  applyPromoCode,
  clearPromoCode,
  getCart,
  removeCartItem,
  updateCartItemQuantity,
} from "./services/cart-service";
import {
  getFirstOrderPromoEligibility,
  isEligibleForFirstOrderPromo,
  type FirstOrderPromoEligibility,
} from "@/features/checkout/lib/first-order-promo";

function revalidateCartPaths() {
  revalidatePath("/", "layout");
  revalidatePath("/cart");
  revalidatePath("/checkout");
}

export async function getCartAction(): Promise<CartState> {
  return getCart();
}

export async function addToCartAction(input: {
  slug: string;
  quantity?: number;
  size?: string;
  colorHex?: string;
}): Promise<{ cart: CartState; message: string }> {
  const cart = await addToCart(input);
  revalidateCartPaths();

  const product = cart.items.find((item) => item.product.slug === input.slug);
  const name = product?.product.name ?? "Item";

  return {
    cart,
    message: `${name} added to your bag`,
  };
}

export async function updateCartItemQuantityAction(
  itemId: string,
  quantity: number,
): Promise<CartState> {
  const cart = await updateCartItemQuantity(itemId, quantity);
  revalidateCartPaths();
  return cart;
}

export async function removeCartItemAction(itemId: string): Promise<CartState> {
  const cart = await removeCartItem(itemId);
  revalidateCartPaths();
  return cart;
}

export async function applyPromoCodeAction(
  code: string,
): Promise<{ cart: CartState; success: boolean; message: string }> {
  const normalized = code.trim().toUpperCase();

  if (!(normalized in PROMO_CODES)) {
    return {
      cart: await getCart(),
      success: false,
      message: "Invalid promo code",
    };
  }

  if (normalized === FIRST_ORDER_PROMO_CODE) {
    const eligibility = await getFirstOrderPromoEligibility();
    if (!isEligibleForFirstOrderPromo(eligibility)) {
      return {
        cart: await getCart(),
        success: false,
        message:
          eligibility.status === "already_ordered"
            ? "First-order 10% off is only for your first paid order."
            : "Sign in with Google to unlock 10% off your first order.",
      };
    }
  }

  const cart = await applyPromoCode(normalized);
  revalidateCartPaths();

  const promo = PROMO_CODES[normalized as PromoCode];
  return {
    cart,
    success: true,
    message: `Promo applied: ${promo.label}`,
  };
}

export async function getFirstOrderPromoStatusAction(): Promise<{
  eligibility: FirstOrderPromoEligibility;
  cart: CartState;
}> {
  const cart = await getCart();
  const eligibility = await getFirstOrderPromoEligibility(cart.promoCode);
  return { eligibility, cart };
}

export async function ensureFirstOrderPromoAction(): Promise<{
  cart: CartState;
  eligibility: FirstOrderPromoEligibility;
  applied: boolean;
  message?: string;
}> {
  const current = await getCart();
  const eligibility = await getFirstOrderPromoEligibility(current.promoCode);

  if (!isEligibleForFirstOrderPromo(eligibility)) {
    if (current.promoCode === FIRST_ORDER_PROMO_CODE) {
      const cart = await clearPromoCode();
      revalidateCartPaths();
      return {
        cart,
        eligibility: await getFirstOrderPromoEligibility(null),
        applied: false,
        message: "First-order promo is no longer available.",
      };
    }

    return { cart: current, eligibility, applied: false };
  }

  if (current.promoCode === FIRST_ORDER_PROMO_CODE) {
    return {
      cart: current,
      eligibility: { ...eligibility, status: "applied" },
      applied: true,
    };
  }

  // Do not override a different promo the shopper already chose.
  if (current.promoCode && current.promoCode !== FIRST_ORDER_PROMO_CODE) {
    return { cart: current, eligibility, applied: false };
  }

  const cart = await applyPromoCode(FIRST_ORDER_PROMO_CODE);
  revalidateCartPaths();

  return {
    cart,
    eligibility: { ...eligibility, status: "applied" },
    applied: true,
    message: "First-order 10% off applied",
  };
}

export async function clearPromoCodeAction(): Promise<CartState> {
  const cart = await clearPromoCode();
  revalidateCartPaths();
  return cart;
}
