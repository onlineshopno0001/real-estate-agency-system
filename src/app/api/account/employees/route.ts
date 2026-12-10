// ============================================================
// GET /api/account/employees
//
// Owner/admin roster for the Employees section: every member of
// the caller's account joined with their real-estate
// `employee_profiles` row (migration 061), when one exists.
// Members without an employee profile yet return
// `employee_profile: null` — the UI treats them as "not set up as
// an employee yet" and the edit form creates the row on save.
//
// This does NOT replace /api/account/members (wacrm's roster) or
// the invitations flow — adding a person to the account still
// happens through wacrm's invite links (Settings → Members). This
// endpoint only layers the agency fields on top.
// ============================================================

import { NextResponse } from "next/server";

import { requireRole, toErrorResponse } from "@/lib/auth/account";
import { isAccountRole } from "@/lib/auth/roles";
import {
  normalizeEmployeePermissions,
  isEmployeeJobRole,
} from "@/lib/employees/permissions";
import type { EmployeeProfile, EmployeeRosterEntry } from "@/types";

interface ProfileRow {
  id: string;
  user_id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  account_role: string;
  created_at: string;
}

interface EmployeeProfileRow {
  profile_id: string;
  user_id: string;
  job_role: string;
  working_area: string | null;
  mobile: string | null;
  is_active: boolean;
  on_leave: boolean;
  permissions: unknown;
  daily_target_calls: number;
}

export async function GET() {
  try {
    const ctx = await requireRole("admin");

    const { data: profiles, error: profilesErr } = await ctx.supabase
      .from("profiles")
      .select("id, user_id, full_name, email, avatar_url, account_role, created_at")
      .eq("account_id", ctx.accountId)
      .order("created_at", { ascending: true });
    if (profilesErr) {
      console.error("[GET /api/account/employees] profiles error:", profilesErr);
      return NextResponse.json(
        { error: "Failed to load employees" },
        { status: 500 },
      );
    }

    const { data: empRows, error: empErr } = await ctx.supabase
      .from("employee_profiles")
      .select(
        "profile_id, user_id, job_role, working_area, mobile, is_active, on_leave, permissions, daily_target_calls",
      )
      .eq("account_id", ctx.accountId);
    if (empErr) {
      console.error("[GET /api/account/employees] employee_profiles error:", empErr);
      return NextResponse.json(
        { error: "Failed to load employees" },
        { status: 500 },
      );
    }

    const byUser = new Map<string, EmployeeProfile>();
    for (const row of (empRows ?? []) as EmployeeProfileRow[]) {
      byUser.set(row.user_id, {
        profile_id: row.profile_id,
        user_id: row.user_id,
        job_role: isEmployeeJobRole(row.job_role) ? row.job_role : "other",
        working_area: row.working_area,
        mobile: row.mobile,
        is_active: row.is_active,
        on_leave: row.on_leave,
        permissions: normalizeEmployeePermissions(row.permissions),
        daily_target_calls: row.daily_target_calls,
      });
    }

    const employees: EmployeeRosterEntry[] = (
      (profiles ?? []) as ProfileRow[]
    ).flatMap((row) => {
      if (!isAccountRole(row.account_role)) return [];
      return [
        {
          user_id: row.user_id,
          full_name: row.full_name ?? "",
          email: row.email,
          avatar_url: row.avatar_url,
          role: row.account_role,
          joined_at: row.created_at,
          employee_profile: byUser.get(row.user_id) ?? null,
        },
      ];
    });

    return NextResponse.json({ employees });
  } catch (err) {
    return toErrorResponse(err);
  }
}
