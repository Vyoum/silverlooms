import { redirect } from "next/navigation";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import type { User, UserRole } from "@/generated/prisma/client";
import { canAccessAdmin, canManageUsers } from "@/features/auth/lib/roles";
import { syncUserFromSupabase } from "@/features/auth/services/user-sync";
import { createClient } from "@/lib/supabase/server";
import { isAuthConfigured } from "@/lib/supabase/env";
import { prisma } from "@/lib/db";
import { ACCOUNT_ROUTE } from "@/lib/auth/routes";

export type AccountProfile = {
  email: string;
  name: string | null;
  dbUserId: string | null;
};

function resolveAuthEmail(authUser: SupabaseUser) {
  const direct = authUser.email?.trim().toLowerCase();
  if (direct) return direct;

  for (const identity of authUser.identities ?? []) {
    const identityEmail = identity.identity_data?.email;
    if (typeof identityEmail === "string" && identityEmail.trim()) {
      return identityEmail.trim().toLowerCase();
    }
  }

  return null;
}

function resolveAuthName(authUser: SupabaseUser) {
  const metadata = authUser.user_metadata ?? {};
  return (
    (metadata.full_name as string | undefined) ??
    (metadata.name as string | undefined) ??
    null
  );
}

async function getSupabaseAuthUser() {
  if (!isAuthConfigured()) return null;

  const supabase = await createClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error) {
    console.error("[auth] getUser failed:", error.message);
    return null;
  }

  return authUser;
}

export async function getSessionUser(): Promise<User | null> {
  const authUser = await getSupabaseAuthUser();
  if (!authUser) return null;

  try {
    return await syncUserFromSupabase(authUser);
  } catch (syncError) {
    console.error("[auth] getSessionUser sync failed:", syncError);
    return null;
  }
}

/** Gate the Stitch profile dashboard on Supabase auth, not Prisma sync. */
export async function requireAccountProfile(): Promise<AccountProfile> {
  const authUser = await getSupabaseAuthUser();

  if (!authUser) {
    redirect(`/login?redirect=${encodeURIComponent(ACCOUNT_ROUTE)}`);
  }

  let dbUser: User | null = null;

  try {
    dbUser = await syncUserFromSupabase(authUser);
  } catch (syncError) {
    console.error("[auth] requireAccountProfile sync failed:", syncError);
  }

  const email = dbUser?.email ?? resolveAuthEmail(authUser);

  if (!email) {
    redirect("/login?error=Could%20not%20read%20your%20account%20email.");
  }

  return {
    email,
    name: dbUser?.name ?? resolveAuthName(authUser),
    dbUserId: dbUser?.id ?? null,
  };
}

export async function requireAuthenticatedUser() {
  const authUser = await getSupabaseAuthUser();
  if (!authUser) {
    redirect("/login");
  }

  try {
    const user = await syncUserFromSupabase(authUser);
    if (!user) {
      redirect(
        "/login?error=" +
          encodeURIComponent("Could not resolve your account email after sign-in."),
      );
    }
    return user;
  } catch (syncError) {
    console.error("[auth] requireAuthenticatedUser sync failed:", syncError);
    redirect(
      "/login?error=" +
        encodeURIComponent(
          "Could not sync your account to the database. Check DATABASE_URL in .env.local and restart the dev server.",
        ),
    );
  }
}

export async function requireAdminUser() {
  // Temporarily open: anyone can open /admin and run admin actions.
  const authUser = await getSupabaseAuthUser();
  if (!authUser) {
    return getOpenAdminUser();
  }

  try {
    const synced = await syncUserFromSupabase(authUser);
    if (!synced) {
      return getOpenAdminUser();
    }
    if (!canAccessAdmin(synced.role)) {
      return getOpenAdminUser();
    }
    return synced;
  } catch (syncError) {
    console.error("[auth] requireAdminUser sync failed:", syncError);
    return getOpenAdminUser();
  }
}

export async function requireSuperAdminUser() {
  const authUser = await getSupabaseAuthUser();
  if (!authUser) {
    return getOpenAdminUser();
  }

  try {
    const synced = await syncUserFromSupabase(authUser);
    if (!synced || !canManageUsers(synced.role)) {
      return getOpenAdminUser();
    }
    return synced;
  } catch (syncError) {
    console.error("[auth] requireSuperAdminUser sync failed:", syncError);
    return getOpenAdminUser();
  }
}

function getOpenAdminUser(): User {
  const now = new Date();
  return {
    id: "open-admin",
    supabaseId: null,
    email: "open-admin@local",
    name: "Open Admin",
    password: null,
    role: "SUPER_ADMIN",
    createdAt: now,
    updatedAt: now,
  };
}

export async function listUsersForAdmin() {
  return prisma.user.findMany({
    orderBy: [{ role: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true,
    },
  });
}

export function formatUserRole(role: UserRole) {
  switch (role) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "ADMIN":
      return "Admin";
    default:
      return "Customer";
  }
}
