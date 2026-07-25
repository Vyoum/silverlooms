"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { useCart } from "@/features/cart/cart-provider";
import {
  getFirstOrderPromoStatusAction,
} from "@/features/cart/actions";
import type { FirstOrderPromoEligibility } from "@/features/checkout/lib/first-order-promo";
import { FIRST_ORDER_PROMO_CODE } from "@/features/cart/lib/constants";

interface FirstOrderPromoBoxProps {
  redirectTo: string;
}

export function FirstOrderPromoBox({ redirectTo }: FirstOrderPromoBoxProps) {
  const { cart, ensureFirstOrderPromo } = useCart();
  const [eligibility, setEligibility] =
    useState<FirstOrderPromoEligibility | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const result = await getFirstOrderPromoStatusAction();
        if (cancelled) return;
        setEligibility(result.eligibility);

        if (
          result.eligibility.status === "eligible" &&
          !result.cart.promoCode
        ) {
          await ensureFirstOrderPromo();
          if (cancelled) return;
          const refreshed = await getFirstOrderPromoStatusAction();
          if (!cancelled) setEligibility(refreshed.eligibility);
        }
      } catch {
        if (!cancelled) setEligibility(null);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [cart.promoCode, ensureFirstOrderPromo]);

  if (!eligibility || eligibility.status === "already_ordered") {
    return null;
  }

  const applied =
    eligibility.status === "applied" ||
    cart.promoCode === FIRST_ORDER_PROMO_CODE;

  if (applied) {
    return (
      <div className="rounded-xl border border-forest/25 bg-forest/5 px-5 py-4">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-forest" />
          <div>
            <p className="text-sm font-medium text-ink">
              First-order 10% off applied
            </p>
            <p className="mt-1 text-sm leading-relaxed text-sage">
              Your Google welcome discount is active and will be taken off
              automatically at checkout.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (eligibility.status === "not_google") {
    return (
      <div className="rounded-xl border border-border bg-cream-warm px-5 py-5">
        <p className="text-[11px] uppercase tracking-[0.18em] text-sage">
          Welcome offer
        </p>
        <h3 className="mt-2 font-serif text-2xl font-medium text-ink">
          Extra 10% off your first order
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-sage">
          Sign in with Google to unlock an automatic 10% discount at checkout.
        </p>
        <div className="mt-4 max-w-sm">
          <GoogleSignInButton redirectTo={redirectTo} variant="light" />
        </div>
      </div>
    );
  }

  // guest or eligible (not yet applied)
  return (
    <div className="rounded-xl border border-border bg-cream-warm px-5 py-5">
      <p className="text-[11px] uppercase tracking-[0.18em] text-sage">
        Welcome offer
      </p>
      <h3 className="mt-2 font-serif text-2xl font-medium text-ink">
        Extra 10% off your first order
      </h3>
      <p className="mt-2 text-sm leading-relaxed text-sage">
        Sign in with Google once — we&apos;ll apply 10% off automatically at
        checkout on your first order.
      </p>
      <div className="mt-4 max-w-sm">
        <GoogleSignInButton redirectTo={redirectTo} variant="light" />
      </div>
    </div>
  );
}
