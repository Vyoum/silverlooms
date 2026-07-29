"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { OrderDetailPanel } from "@/features/admin/components/order-detail-panel";
import { updateOrderReturnStatusAction } from "@/features/admin/actions/commerce-actions";
import type { AdminOrderRow } from "@/features/admin/services/order-admin-service";
import type { ReturnStatus } from "@/generated/prisma/client";
import { RETURN_POLICY_POINTS } from "@/lib/order-returns/constants";
import { getReturnStatusLabel } from "@/lib/order-returns/eligibility";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const returnStatusOptions: ReturnStatus[] = [
  "REQUESTED",
  "RECEIVED_AT_WAREHOUSE",
  "REFUND_INITIATED",
  "REFUNDED",
  "REJECTED",
];

function returnStatusClass(status: ReturnStatus) {
  switch (status) {
    case "REQUESTED":
      return "bg-amber-100 text-amber-800";
    case "RECEIVED_AT_WAREHOUSE":
      return "bg-sky-100 text-sky-800";
    case "REFUND_INITIATED":
      return "bg-violet-100 text-violet-800";
    case "REFUNDED":
      return "bg-emerald-100 text-emerald-800";
    case "REJECTED":
      return "bg-red-100 text-red-800";
    default:
      return "bg-admin-canvas text-admin-muted";
  }
}

interface ReturnsConsoleProps {
  orders: AdminOrderRow[];
}

export function ReturnsConsole({ orders }: ReturnsConsoleProps) {
  const [query, setQuery] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return orders;

    return orders.filter(
      (order) =>
        order.orderNumber.toLowerCase().includes(normalizedQuery) ||
        order.customerName.toLowerCase().includes(normalizedQuery) ||
        order.customerEmail.toLowerCase().includes(normalizedQuery),
    );
  }, [orders, query]);

  function handleReturnStatusChange(orderId: string, returnStatus: ReturnStatus) {
    startTransition(async () => {
      await updateOrderReturnStatusAction(orderId, returnStatus);
      router.refresh();
    });
  }

  return (
    <>
      <article className="rounded-2xl border border-admin-border bg-admin-surface p-6">
        <div className="mb-6 rounded-xl border border-admin-border bg-admin-canvas p-4">
          <h2 className="text-sm font-medium text-admin-ink">Return policy shown to customers</h2>
          <ul className="mt-3 space-y-2 text-sm text-admin-muted">
            {RETURN_POLICY_POINTS.map((point) => (
              <li key={point}>• {point}</li>
            ))}
          </ul>
        </div>

        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-serif text-2xl font-medium text-admin-ink">Returns</h2>
            <p className="mt-1 text-sm text-admin-muted">
              Customer return requests appear here. Update status as items move through
              warehouse receipt and refund.
            </p>
          </div>
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-admin-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search order #, name, email…"
              className="h-10 rounded-xl border-admin-border bg-admin-canvas pl-10 text-sm"
            />
          </div>
        </div>

        <div className="mb-4 text-sm text-admin-muted">
          Showing {filtered.length} return request{filtered.length === 1 ? "" : "s"}
        </div>

        {filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-admin-muted">
            No return requests yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead>
                <tr className="border-b border-admin-border text-[11px] uppercase tracking-wider text-admin-muted">
                  <th className="pb-3 font-medium">Order</th>
                  <th className="pb-3 font-medium">Customer</th>
                  <th className="pb-3 font-medium">Total</th>
                  <th className="pb-3 font-medium">Requested</th>
                  <th className="pb-3 font-medium">Return status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((order) => (
                  <tr
                    key={order.id}
                    className="cursor-pointer border-b border-admin-border/70 transition-colors hover:bg-admin-canvas/60"
                    onClick={() => setSelectedOrderId(order.id)}
                  >
                    <td className="py-4 font-medium text-admin-ink">{order.orderNumber}</td>
                    <td className="py-4">
                      <p className="text-admin-ink">{order.customerName}</p>
                      <p className="text-xs text-admin-muted">{order.customerEmail}</p>
                    </td>
                    <td className="py-4 font-medium text-admin-ink">{order.total}</td>
                    <td className="py-4 text-admin-muted">
                      {order.returnRequestedAt ?? "—"}
                    </td>
                    <td className="py-4" onClick={(event) => event.stopPropagation()}>
                      <select
                        value={order.returnStatus}
                        disabled={pending}
                        onChange={(event) =>
                          handleReturnStatusChange(
                            order.id,
                            event.target.value as ReturnStatus,
                          )
                        }
                        className={cn(
                          "rounded-full border-0 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider outline-none",
                          returnStatusClass(order.returnStatus),
                        )}
                      >
                        {returnStatusOptions.map((status) => (
                          <option key={status} value={status}>
                            {getReturnStatusLabel(status) ?? status}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>

      {selectedOrderId ? (
        <OrderDetailPanel
          orderId={selectedOrderId}
          onClose={() => setSelectedOrderId(null)}
          onUpdated={() => router.refresh()}
        />
      ) : null}
    </>
  );
}
