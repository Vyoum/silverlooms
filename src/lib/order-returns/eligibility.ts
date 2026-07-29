import type { Order, ReturnStatus } from "@/generated/prisma/client";
import { RETURN_WINDOW_DAYS } from "./constants";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function getDeliveryDate(order: Pick<Order, "deliveredAt" | "updatedAt" | "status">) {
  if (order.deliveredAt) return order.deliveredAt;
  if (order.status === "DELIVERED") return order.updatedAt;
  return null;
}

export function getReturnDeadline(order: Pick<Order, "deliveredAt" | "updatedAt" | "status">) {
  const deliveredAt = getDeliveryDate(order);
  if (!deliveredAt) return null;
  return new Date(deliveredAt.getTime() + RETURN_WINDOW_DAYS * MS_PER_DAY);
}

export function isWithinReturnWindow(
  order: Pick<Order, "deliveredAt" | "updatedAt" | "status">,
  now = new Date(),
) {
  const deadline = getReturnDeadline(order);
  if (!deadline) return false;
  return now.getTime() <= deadline.getTime();
}

export function getReturnStatusLabel(status: ReturnStatus) {
  switch (status) {
    case "REQUESTED":
      return "Return requested";
    case "RECEIVED_AT_WAREHOUSE":
      return "Received at warehouse";
    case "REFUND_INITIATED":
      return "Refund initiated";
    case "REFUNDED":
      return "Refunded";
    case "REJECTED":
      return "Return rejected";
    default:
      return null;
  }
}

export type ReturnAvailability =
  | { kind: "eligible"; deadline: Date }
  | { kind: "active_return"; status: ReturnStatus; label: string }
  | { kind: "awaiting_delivery" }
  | { kind: "window_closed" }
  | { kind: "hidden" };

export function getReturnAvailability(
  order: Pick<
    Order,
    | "status"
    | "paymentStatus"
    | "returnStatus"
    | "deliveredAt"
    | "updatedAt"
  >,
  now = new Date(),
): ReturnAvailability {
  if (order.paymentStatus !== "PAID" || order.status === "CANCELLED") {
    return { kind: "hidden" };
  }

  if (order.returnStatus !== "NONE") {
    return {
      kind: "active_return",
      status: order.returnStatus,
      label: getReturnStatusLabel(order.returnStatus) ?? "Return in progress",
    };
  }

  if (order.status !== "DELIVERED") {
    return { kind: "awaiting_delivery" };
  }

  const deadline = getReturnDeadline(order);
  if (!deadline || now.getTime() > deadline.getTime()) {
    return { kind: "window_closed" };
  }

  return { kind: "eligible", deadline };
}

export function canRequestOrderReturn(
  order: Pick<
    Order,
    | "status"
    | "paymentStatus"
    | "returnStatus"
    | "deliveredAt"
    | "updatedAt"
  >,
  now = new Date(),
) {
  return getReturnAvailability(order, now).kind === "eligible";
}
