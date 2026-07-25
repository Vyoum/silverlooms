import type { User as SupabaseUser } from "@supabase/supabase-js";
import { prisma } from "@/lib/db";
import { createClient } from "@/lib/supabase/server";
import { isAuthConfigured } from "@/lib/supabase/env";
import { syncUserFromSupabase } from "@/features/auth/services/user-sync";
import {
  FIRST_ORDER_PROMO_CODE,
  PROMO_CODES,
} from "@/features/cart/lib/constants";

export type FirstOrderPromoStatus =
  | "guest"
  | "eligible"
  | "applied"
  | "not_google"
  | "already_ordered";

export type FirstOrderPromoEligibility = {
  status: FirstOrderPromoStatus;
  signedIn: boolean;
  signedInWithGoogle: boolean;
  isFirstOrder: boolean;
  userId: string | null;
  email: string | null;
  promoCode: typeof FIRST_ORDER_PROMO_CODE;
  discountPercent: number;
  label: string;
};

function hasGoogleIdentity(authUser: SupabaseUser) {
  const identities = authUser.identities ?? [];
  if (identities.some((identity) => identity.provider === "google")) {
    return true;
  }

  const provider = authUser.app_metadata?.provider;
  return provider === "google";
}

export async function countPaidOrdersForCustomer(input: {
  userId?: string | null;
  email?: string | null;
}) {
  const email = input.email?.trim().toLowerCase() || null;
  const clauses = [
    input.userId ? { userId: input.userId } : null,
    email ? { customerEmail: email } : null,
  ].filter(Boolean) as Array<{ userId: string } | { customerEmail: string }>;

  if (clauses.length === 0) return 0;

  return prisma.order.count({
    where: {
      paymentStatus: "PAID",
      OR: clauses,
    },
  });
}

export async function getFirstOrderPromoEligibility(
  currentPromoCode?: string | null,
): Promise<FirstOrderPromoEligibility> {
  const promo = PROMO_CODES[FIRST_ORDER_PROMO_CODE];
  const base = {
    promoCode: FIRST_ORDER_PROMO_CODE,
    discountPercent: promo.value,
    label: promo.label,
    signedIn: false,
    signedInWithGoogle: false,
    isFirstOrder: true,
    userId: null as string | null,
    email: null as string | null,
  };

  if (!isAuthConfigured()) {
    return { ...base, status: "guest" };
  }

  const supabase = await createClient();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();

  if (!authUser) {
    return { ...base, status: "guest" };
  }

  const signedInWithGoogle = hasGoogleIdentity(authUser);
  let dbUser = null;
  try {
    dbUser = await syncUserFromSupabase(authUser);
  } catch (error) {
    console.error("[promo] first-order sync failed:", error);
  }

  const email =
    dbUser?.email ?? authUser.email?.trim().toLowerCase() ?? null;
  const userId = dbUser?.id ?? null;
  const paidCount = await countPaidOrdersForCustomer({ userId, email });
  const isFirstOrder = paidCount === 0;

  const shared = {
    ...base,
    signedIn: true,
    signedInWithGoogle,
    isFirstOrder,
    userId,
    email,
  };

  if (!signedInWithGoogle) {
    return { ...shared, status: "not_google" };
  }

  if (!isFirstOrder) {
    return { ...shared, status: "already_ordered" };
  }

  if (currentPromoCode?.toUpperCase() === FIRST_ORDER_PROMO_CODE) {
    return { ...shared, status: "applied" };
  }

  return { ...shared, status: "eligible" };
}

export function isEligibleForFirstOrderPromo(
  eligibility: FirstOrderPromoEligibility,
) {
  return (
    eligibility.signedInWithGoogle &&
    eligibility.isFirstOrder &&
    (eligibility.status === "eligible" || eligibility.status === "applied")
  );
}

export function calculatePercentDiscount(subtotal: number, percent: number) {
  return Math.round((subtotal * percent) / 100);
}
