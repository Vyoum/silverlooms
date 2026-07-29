"use client";

import { useState, useTransition } from "react";
import { RotateCcw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { requestOrderReturnAction } from "@/features/account/actions/return-actions";
import {
  RETURN_POLICY_POINTS,
  RETURN_POLICY_SUMMARY,
} from "@/lib/order-returns/constants";
import {
  getReturnAvailability,
  type ReturnAvailability,
} from "@/lib/order-returns/eligibility";
import type { Order } from "@/generated/prisma/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type OrderReturnFields = Pick<
  Order,
  "status" | "paymentStatus" | "returnStatus" | "deliveredAt" | "updatedAt"
>;

interface OrderReturnButtonProps {
  orderId: string;
  orderNumber: string;
  order: OrderReturnFields;
}

function formatDeadline(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function ReturnStatusBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-cream-warm px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] text-forest">
      <RotateCcw className="size-3.5" />
      {label}
    </span>
  );
}

export function OrderReturnButton({
  orderId,
  orderNumber,
  order,
}: OrderReturnButtonProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const availability = getReturnAvailability(order);

  if (availability.kind === "hidden") {
    return null;
  }

  function handleConfirm() {
    setError(null);
    startTransition(async () => {
      const result = await requestOrderReturnAction(orderId);
      if (!result.success) {
        setError(result.error ?? "Could not request return.");
        return;
      }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <ReturnAction availability={availability} onClick={() => setOpen(true)} />

      {open && availability.kind === "eligible" ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.16em] text-sage">
                  Return items
                </p>
                <h3 className="mt-1 font-serif text-2xl text-ink">
                  Order #{orderNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-sage transition-colors hover:bg-cream-warm hover:text-ink"
                aria-label="Close return dialog"
              >
                <X className="size-5" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-sage">{RETURN_POLICY_SUMMARY}</p>

            <ul className="mt-4 space-y-2 rounded-xl bg-cream-warm px-4 py-3 text-sm text-ink">
              {RETURN_POLICY_POINTS.map((point) => (
                <li key={point} className="flex gap-2">
                  <span className="text-forest">•</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            {error ? <p className="mt-4 text-sm text-red-600">{error}</p> : null}

            <div className="mt-6 flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1 rounded-full"
                disabled={pending}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className={cn(
                  "flex-1 rounded-full bg-forest text-white hover:bg-forest/90",
                  pending && "opacity-70",
                )}
                disabled={pending}
                onClick={handleConfirm}
              >
                {pending ? "Submitting…" : "Confirm return"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function ReturnAction({
  availability,
  onClick,
}: {
  availability: ReturnAvailability;
  onClick: () => void;
}) {
  if (availability.kind === "active_return") {
    return <ReturnStatusBadge label={availability.label} />;
  }

  if (availability.kind === "eligible") {
    return (
      <div>
        <button
          type="button"
          onClick={onClick}
          className="inline-flex items-center gap-2 rounded-full bg-forest px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-white transition-colors hover:bg-forest/90"
        >
          <RotateCcw className="size-3.5" />
          Return items
        </button>
        <p className="mt-2 text-xs text-sage">
          Return by {formatDeadline(availability.deadline)}
        </p>
      </div>
    );
  }

  if (availability.kind === "awaiting_delivery") {
    return (
      <div>
        <button
          type="button"
          disabled
          className="inline-flex cursor-not-allowed items-center gap-2 rounded-full border border-border px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-sage"
        >
          <RotateCcw className="size-3.5" />
          Return items
        </button>
        <p className="mt-2 text-xs text-sage">
          Available within 3 days after delivery
        </p>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        disabled
        className="inline-flex cursor-not-allowed items-center gap-2 rounded-full border border-border px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-sage"
      >
        <RotateCcw className="size-3.5" />
        Return items
      </button>
      <p className="mt-2 text-xs text-sage">Return window closed (3 days after delivery)</p>
    </div>
  );
}
