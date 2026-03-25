"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  BookOpen,
  GitBranch,
  Users,
  BarChart3,
  Settings,
  GraduationCap,
  CheckCircle,
  TrendingUp,
  ChevronLeft,
  LogOut,
} from "lucide-react";
import type { UserRole } from "@/types";

interface SidebarLink {
  label: string;
  href: string;
  icon: React.ReactNode;
}

const roleLinks: Record<UserRole, SidebarLink[]> = {
  admin: [
    { label: "Dashboard", href: "/admin", icon: <LayoutDashboard size={20} /> },
    { label: "Courses", href: "/admin/courses", icon: <BookOpen size={20} /> },
    { label: "Prerequisites", href: "/admin/prerequisites", icon: <GitBranch size={20} /> },
    { label: "Users", href: "/admin/users", icon: <Users size={20} /> },
    { label: "Reports", href: "/admin/reports", icon: <BarChart3 size={20} /> },
    { label: "Settings", href: "/admin/settings", icon: <Settings size={20} /> },
  ],
  faculty: [
    { label: "Dashboard", href: "/faculty", icon: <LayoutDashboard size={20} /> },
    { label: "Courses", href: "/faculty/courses", icon: <BookOpen size={20} /> },
    { label: "Prerequisites", href: "/faculty/prerequisites", icon: <GitBranch size={20} /> },
    { label: "Students", href: "/faculty/students", icon: <GraduationCap size={20} /> },
    { label: "Eligibility", href: "/faculty/eligibility", icon: <CheckCircle size={20} /> },
  ],
  student: [
    { label: "Dashboard", href: "/student", icon: <LayoutDashboard size={20} /> },
    { label: "Courses", href: "/student/courses", icon: <BookOpen size={20} /> },
    { label: "Prerequisites", href: "/student/prerequisites", icon: <GitBranch size={20} /> },
    { label: "Eligibility", href: "/student/eligibility", icon: <CheckCircle size={20} /> },
    { label: "Progress", href: "/student/progress", icon: <TrendingUp size={20} /> },
  ],
};

const roleLabels: Record<UserRole, string> = {
  admin: "Administrator",
  faculty: "Faculty",
  student: "Student",
};

interface SidebarProps {
  role: UserRole;
  userName?: string;
}

export default function Sidebar({ role, userName = "User" }: SidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const links = roleLinks[role];

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 72 : 260 }}
      transition={{ duration: 0.3, ease: "easeInOut" }}
      className="fixed left-0 top-0 z-40 h-screen bg-neutral-950 border-r border-neutral-800 flex flex-col"
    >
      {/* Logo */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-neutral-800">
        <AnimatePresence mode="wait">
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2"
            >
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center">
                <GitBranch size={18} className="text-white" />
              </div>
              <span className="text-lg font-bold text-white tracking-tight">
                AcadFlow
              </span>
            </motion.div>
          )}
        </AnimatePresence>
        {collapsed && (
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center mx-auto">
            <GitBranch size={18} className="text-white" />
          </div>
        )}
      </div>

      {/* Role badge */}
      <div className="px-4 py-3">
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-xs font-medium text-neutral-500 uppercase tracking-wider"
          >
            {roleLabels[role]}
          </motion.div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-2 space-y-1 overflow-y-auto">
        {links.map((link) => {
          const isActive =
            pathname === link.href ||
            (link.href !== `/${role}` && pathname.startsWith(link.href));

          return (
            <Link key={link.href} href={link.href}>
              <motion.div
                whileHover={{ x: 2 }}
                whileTap={{ scale: 0.98 }}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors relative",
                  isActive
                    ? "text-white"
                    : "text-neutral-400 hover:text-white hover:bg-neutral-900"
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active"
                    className="absolute inset-0 rounded-lg bg-gradient-to-r from-violet-600/20 to-indigo-600/20 border border-violet-500/30"
                    transition={{ duration: 0.3 }}
                  />
                )}
                <span className="relative z-10">{link.icon}</span>
                <AnimatePresence mode="wait">
                  {!collapsed && (
                    <motion.span
                      initial={{ opacity: 0, width: 0 }}
                      animate={{ opacity: 1, width: "auto" }}
                      exit={{ opacity: 0, width: 0 }}
                      className="relative z-10 whitespace-nowrap"
                    >
                      {link.label}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.div>
            </Link>
          );
        })}
      </nav>

      {/* Bottom section */}
      <div className="border-t border-neutral-800 p-3 space-y-2">
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="px-2 py-1"
          >
            <p className="text-sm font-medium text-white truncate">{userName}</p>
            <p className="text-xs text-neutral-500 capitalize">{role}</p>
          </motion.div>
        )}
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-neutral-400 hover:text-red-400 hover:bg-neutral-900 transition-colors flex-1"
          >
            <LogOut size={18} />
            {!collapsed && <span>Logout</span>}
          </Link>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
          >
            <motion.div
              animate={{ rotate: collapsed ? 180 : 0 }}
              transition={{ duration: 0.3 }}
            >
              <ChevronLeft size={18} />
            </motion.div>
          </button>
        </div>
      </div>
    </motion.aside>
  );
}
