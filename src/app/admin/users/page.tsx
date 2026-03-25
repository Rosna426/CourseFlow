"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import DataTable from "@/components/DataTable";
import { PageContainer, SectionHeader, GradientButton, Badge } from "@/components/ui";
import AnimatedCard from "@/components/AnimatedCard";
import { Search, UserPlus } from "lucide-react";
import { fetchUsers } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import type { User } from "@/types";

const roleColors: Record<string, "info" | "success" | "warning"> = {
  admin: "warning",
  faculty: "info",
  student: "success",
};

const columns = [
  {
    key: "full_name",
    label: "Name",
    render: (item: Record<string, unknown>) => (
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white">
          {String(item.full_name).charAt(0)}
        </div>
        <span className="font-medium text-white">{String(item.full_name)}</span>
      </div>
    ),
  },
  { key: "email", label: "Email" },
  {
    key: "role",
    label: "Role",
    render: (item: Record<string, unknown>) => (
      <Badge variant={roleColors[String(item.role)]}>
        {String(item.role)}
      </Badge>
    ),
  },
  { key: "department", label: "Department" },
  {
    key: "created_at",
    label: "Joined",
    render: (item: Record<string, unknown>) => (
      <span className="text-neutral-400">
        {typeof item.created_at === "string"
          ? new Date(item.created_at).toLocaleDateString()
          : "—"}
      </span>
    ),
  },
];

export default function AdminUsersPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { user } = useAuth();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchUsers();
        if (!mounted) return;
        setUsers(data);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load users";
        setError(message);
        setUsers([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [searchQuery, users]);

  return (
    <DashboardShell role="admin" title="Users" subtitle="Manage all system users" userName={user?.full_name ?? "Admin"}>
      <PageContainer>
        <SectionHeader
          title="User Management"
          description="Manage admin, faculty, and student accounts"
          action={
            <GradientButton>
              <span className="flex items-center gap-2">
                <UserPlus size={16} />
                Add User
              </span>
            </GradientButton>
          }
        />

        <AnimatedCard delay={0.1} hover={false}>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search users by name or email..."
              className="w-full pl-9 pr-4 py-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-violet-500/50 transition-colors"
            />
          </div>
        </AnimatedCard>

        <DataTable
          columns={columns}
          data={filtered as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading users…" : error ? error : "No users found"}
        />
      </PageContainer>
    </DashboardShell>
  );
}
