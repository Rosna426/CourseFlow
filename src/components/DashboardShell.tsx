"use client";

import Sidebar from "@/components/Sidebar";
import Navbar from "@/components/Navbar";
import type { UserRole } from "@/types";

interface DashboardShellProps {
  children: React.ReactNode;
  role: UserRole;
  title: string;
  subtitle?: string;
  userName?: string;
}

export default function DashboardShell({
  children,
  role,
  title,
  subtitle,
  userName,
}: DashboardShellProps) {
  return (
    <div className="min-h-screen bg-neutral-950 text-white">
      <Sidebar role={role} userName={userName} />
      <div className="pl-[260px] transition-all duration-300">
        <Navbar title={title} subtitle={subtitle} />
        <main>{children}</main>
      </div>
    </div>
  );
}
