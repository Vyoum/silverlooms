import { requireAdminUser } from "@/features/auth/services/session";
import { ReturnsConsole } from "@/features/admin/components/returns-console";
import { listReturnsForAdmin } from "@/features/admin/services/order-admin-service";

export async function AdminReturnsPage() {
  await requireAdminUser();
  const orders = await listReturnsForAdmin();

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-3xl font-medium text-admin-ink">Returns</h1>
        <p className="mt-2 max-w-2xl text-sm text-admin-muted">
          Review customer return requests, track warehouse receipt, and mark refunds once
          processed.
        </p>
      </div>

      <ReturnsConsole orders={orders} />
    </div>
  );
}
