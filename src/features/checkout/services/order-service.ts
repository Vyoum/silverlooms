import { prisma } from "@/lib/db";
import { getRazorpayClient } from "@/lib/razorpay/server";
import {
  applyPromoCode,
  getCart,
} from "@/features/cart/services/cart-service";
import { FIRST_ORDER_PROMO_CODE } from "@/features/cart/lib/constants";
import { calculateCartSummary } from "@/features/cart/lib/summary";
import { markOrderPaid } from "@/features/checkout/services/order-fulfillment";
import { estimateShippingRateForCheckout } from "@/lib/delhivery/shipping-rate";
import {
  calculatePercentDiscount,
  getFirstOrderPromoEligibility,
  isEligibleForFirstOrderPromo,
} from "@/features/checkout/lib/first-order-promo";
import type { ShippingDetails, CheckoutSession } from "../types";

function generateOrderNumber() {
  const suffix = Date.now().toString(36).toUpperCase();
  return `SL-${suffix}`;
}

export async function createCheckoutSession(
  shipping: ShippingDetails,
  userId?: string,
): Promise<CheckoutSession> {
  let cart = await getCart();

  if (cart.items.length === 0) {
    throw new Error("Your bag is empty.");
  }

  const eligibility = await getFirstOrderPromoEligibility(cart.promoCode);
  const eligibleForFirstOrder = isEligibleForFirstOrderPromo(eligibility);

  // Auto-apply first-order Google promo at checkout when eligible.
  if (eligibleForFirstOrder && cart.promoCode !== FIRST_ORDER_PROMO_CODE) {
    if (!cart.promoCode) {
      cart = await applyPromoCode(FIRST_ORDER_PROMO_CODE);
    }
  }

  // Strip FIRST10 if the shopper is no longer eligible.
  if (
    cart.promoCode === FIRST_ORDER_PROMO_CODE &&
    !eligibleForFirstOrder
  ) {
    throw new Error(
      "Your first-order 10% off requires Google sign-in and applies to your first paid order only.",
    );
  }

  let promoCode = cart.promoCode;
  let discount = cart.summary.discount;

  if (eligibleForFirstOrder && !promoCode) {
    promoCode = FIRST_ORDER_PROMO_CODE;
    discount = calculatePercentDiscount(cart.summary.subtotal, 10);
  } else if (promoCode === FIRST_ORDER_PROMO_CODE) {
    discount = calculatePercentDiscount(cart.summary.subtotal, 10);
  } else {
    discount = calculateCartSummary(cart.items, promoCode).discount;
  }

  const itemCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const shippingQuote = await estimateShippingRateForCheckout({
    destinationPincode: shipping.shippingPincode,
    itemCount,
  });

  if (!shippingQuote.serviceable) {
    throw new Error(shippingQuote.message);
  }

  const shippingCost = shippingQuote.shippingCost;
  const discountedSubtotal = Math.max(cart.summary.subtotal - discount, 0);
  const total = discountedSubtotal + shippingCost;
  const orderNumber = generateOrderNumber();
  const amountPaise = total * 100;

  const order = await prisma.order.create({
    data: {
      orderNumber,
      userId: userId ?? eligibility.userId ?? undefined,
      customerName: shipping.customerName,
      customerEmail: shipping.customerEmail,
      customerPhone: shipping.customerPhone,
      status: "PENDING",
      paymentStatus: "PENDING",
      subtotal: cart.summary.subtotal,
      shippingCost,
      discount,
      total,
      promoCode: promoCode ?? null,
      shippingLine1: shipping.shippingLine1,
      shippingLine2: shipping.shippingLine2,
      shippingCity: shipping.shippingCity,
      shippingState: shipping.shippingState,
      shippingPincode: shipping.shippingPincode,
      items: {
        create: cart.items.map((item) => ({
          productId: item.product.id,
          productName: item.product.name,
          productSlug: item.product.slug,
          quantity: item.quantity,
          unitPrice: item.product.price,
          size: item.size,
          colorHex: item.colorHex,
        })),
      },
    },
  });

  const razorpay = getRazorpayClient();
  const razorpayOrder = await razorpay.orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt: order.orderNumber,
    notes: {
      orderId: order.id,
      orderNumber: order.orderNumber,
    },
  });

  await prisma.order.update({
    where: { id: order.id },
    data: { razorpayOrderId: razorpayOrder.id },
  });

  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  if (!keyId) {
    throw new Error("Razorpay key ID is not configured.");
  }

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    razorpayOrderId: razorpayOrder.id,
    amount: total,
    currency: "INR",
    keyId,
    prefill: {
      name: shipping.customerName,
      email: shipping.customerEmail,
      contact: shipping.customerPhone,
    },
  };
}

export async function completeOrderPayment(input: {
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  return markOrderPaid({
    orderId: input.orderId,
    razorpayOrderId: input.razorpayOrderId,
    razorpayPaymentId: input.razorpayPaymentId,
  });
}

export async function getPaidOrderConfirmation(orderNumber: string) {
  return prisma.order.findFirst({
    where: { orderNumber, paymentStatus: "PAID" },
    select: {
      orderNumber: true,
      delhiveryWaybill: true,
    },
  });
}
