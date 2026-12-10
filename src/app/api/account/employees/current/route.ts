// ============================================================
// GET /api/account/employees/current
//
// The signed-in user's OWN employee profile + permissions. The
// sidebar uses this (for role=agent) to hide sections the owner
// has not granted. Returns the default permissions when the user
// has no employee_profiles row yet, so a freshly invited employee
// still gets the standard employee dashboard.
// ============================================================

import { NextResponse } from "next/server";

import { getCurrentAccount, toErrorResponse } from "@/lib/auth/account";
import {
  DEFAULT_EMPLOYEE_PERMISSIONS,
  normalizeEmployeePermissions,
} from "@/lib/employees/permissions";

export async function GET() {
  try {
    const ctx = await getCurrentAccount();

    const { data, error } = await ctx.supabase
      .from("employee_profiles")
      .select("permissions, is_active, on_leave")
      .eq("account_id", ctx.accountId)
      .eq("user_id", ctx.userId)
      .maybeSingle();
    if (error) {
      console.error("[GET /api/account/employees/current] error:", error);
      return NextResponse.json(
        { error: "Failed to load permissions" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      role: ctx.role,
      permissions: data
        ? normalizeEmployeePermissions(data.permissions)
        : DEFAULT_EMPLOYEE_PERMISSIONS,
      is_active: data?.is_active ?? true,
      on_leave: data?.on_leave ?? false,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
