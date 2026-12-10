'use client';

// ============================================================
// /employees — Owner's Employees section (real-estate extension)
//
// Owner/admin only, enforced twice: the sidebar only shows this
// entry to owner/admin, this page renders the manager only
// inside <RequireRole min="admin">, and the API routes behind it
// requireRole("admin") on the server. Login is wacrm's own — this
// page assumes an authenticated session like every other
// dashboard page (DashboardShell redirects to /login otherwise).
// ============================================================

import { RequireRole } from '@/components/auth/require-role';
import { EmployeesManager } from '@/components/employees/employees-manager';

export default function EmployeesPage() {
  return (
    <RequireRole min="admin">
      <EmployeesManager />
    </RequireRole>
  );
}
