"use server";

import { revalidatePath } from "next/cache";
import { requireAccountProfile } from "@/features/auth/services/session";
import { canRequestOrderReturn } from "@/lib/order-returns/eligibility";
import { prisma } from "@/lib/db";

export type ReturnActionResult = { success: boolean; error?: string };

export async function requestOrderReturnAction(
  orderId: string,
): Promise<ReturnActionResult> {
  try {
    const profile = await requireAccountProfile();
    if (!profile.dbUserId) {
      return { success: false, error: "Sign in to request a return." };
    }

    const order = await prisma.order.findFirst({
      where: {
        id: orderId,
        userId: profile.dbUserId,
      },
    });

    if (!order) {
      return { success: false, error: "Order not found." };
    }

    if (!canRequestOrderReturn(order)) {
      return {
        success: false,
        error:
          "This order is not eligible for return. Returns are accepted within 3 days of delivery on paid, delivered orders.",
      };
    }

    await prisma.order.update({
      where: { id: order.id },
      data: {
        returnStatus: "REQUESTED",
        returnRequestedAt: new Date(),
      },
    });

    revalidatePath("/account");
    revalidatePath("/admin/commerce");
    revalidatePath("/admin/returns");

    return { success: true };
  } catch (error) {
    console.error("[account] requestOrderReturnAction failed:", error);
    return { success: false, error: "Could not submit your return request." };
  }
}
