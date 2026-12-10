// ============================================================
// PUT /api/account/employees/:userId
//
// Owner/admin only. Creates or updates the target member's
// real-estate `employee_profiles` row (migration 061): agency job
// role, working area, mobile, active/leave state, daily call
// target, and the owner-controlled dashboard permissions.
//
// The target must already be a member of the caller's account —
// adding a person to the account itself stays on wacrm's invite
// flow (Settings → Members / InviteMemberDialog); this route
// never creates auth users or profiles.
// ============================================================

import { NextResponse } from "next/server";

import { requireRole, toErrorResponse, ForbiddenError } from "@/lib/auth/account";
import {
  isEmployeeJobRole,
  normalizeEmployeePermissions,
} from "@/lib/employees/permissions";

interface UpsertBody {
  job_role?: unknown;
  working_area?: unknown;
  mobile?: unknown;
  is_active?: unknown;
  on_leave?: unknown;
  daily_target_calls?: unknown;
  permissions?: unknown;
}

function optString(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  return trimmed ? trimmed.slice(0, 200) : null;
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const ctx = await requireRole("admin");
    const { userId } = await params;

    const body = (await req.json().catch(() => ({}))) as UpsertBody;

    if (body.job_role !== undefined && !isEmployeeJobRole(body.job_role)) {
      return NextResponse.json({ error: "Invalid job_role" }, { status: 400 });
    }
    if (
      body.daily_target_calls !== undefined &&
      (typeof body.daily_target_calls !== "number" ||
        !Number.isInteger(body.daily_target_calls) ||
        body.daily_target_calls < 0 ||
        body.daily_target_calls > 1000)
    ) {
      return NextResponse.json(
        { error: "Invalid daily_target_calls" },
        { status: 400 },
      );
    }
    for (const flag of ["is_active", "on_leave"] as const) {
      if (body[flag] !== undefined && typeof body[flag] !== "boolean") {
        return NextResponse.json({ error: `Invalid ${flag}` }, { status: 400 });
      }
    }

    // Target must be a member of THIS account.
    const { data: profile, error: profileErr } = await ctx.supabase
      .from("profiles")
      .select("id")
      .eq("account_id", ctx.accountId)
      .eq("user_id", userId)
      .maybeSingle();
    if (profileErr) {
      console.error("[PUT /api/account/employees] profile lookup:", profileErr);
      return NextResponse.json(
        { error: "Failed to save employee" },
        { status: 500 },
      );
    }
    if (!profile) throw new ForbiddenError("Not a member of this account");

    const row = {
      profile_id: profile.id as string,
      account_id: ctx.accountId,
      user_id: userId,
      job_role: isEmployeeJobRole(body.job_role) ? body.job_role : "sales",
      working_area: optString(body.working_area),
      mobile: optString(body.mobile),
      is_active: typeof body.is_active === "boolean" ? body.is_active : true,
      on_leave: typeof body.on_leave === "boolean" ? body.on_leave : false,
      daily_target_calls:
        typeof body.daily_target_calls === "number"
          ? body.daily_target_calls
          : 0,
      permissions: normalizeEmployeePermissions(body.permissions),
    };

    const { data, error } = await ctx.supabase
      .from("employee_profiles")
      .upsert(row, { onConflict: "profile_id" })
      .select(
        "profile_id, user_id, job_role, working_area, mobile, is_active, on_leave, permissions, daily_target_calls",
      )
      .single();
    if (error) {
      console.error("[PUT /api/account/employees] upsert error:", error);
      return NextResponse.json(
        { error: "Failed to save employee" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      employee_profile: {
        ...data,
        job_role: isEmployeeJobRole(data.job_role) ? data.job_role : "other",
        permissions: normalizeEmployeePermissions(data.permissions),
      },
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
