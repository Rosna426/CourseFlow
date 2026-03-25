"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import StatCard from "@/components/StatCard";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader } from "@/components/ui";
import { PulsingDot } from "@/components/magic-ui";
import { BookOpen, Users, GitBranch, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchEnrollments, fetchPrerequisites, fetchUsers } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Enrollment, Prerequisite, User } from "@/types";

const activityColors: Record<string, string> = {
  info: "bg-violet-500",
  warning: "bg-amber-500",
  error: "bg-red-500",
  success: "bg-emerald-500",
};

type ActivityRow = {
  id: string;
  action: string;
  course: string;
  time: string;
  type: "info" | "warning" | "error" | "success";
};

function timeAgo(iso: string): string {
  const dt = new Date(iso);
  const diffMs = Date.now() - dt.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (Number.isNaN(mins)) return "—";
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [prereqs, setPrereqs] = useState<Prerequisite[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [activity, setActivity] = useState<ActivityRow[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [c, u, p, e] = await Promise.all([
          fetchCourses(),
          fetchUsers(),
          fetchPrerequisites(),
          fetchEnrollments(),
        ]);

        if (!mounted) return;
        setCourses(c);
        setUsers(u);
        setPrereqs(p);
        setEnrollments(e);

        // Recent activity derived from latest users/courses.
        const items: ActivityRow[] = [];
        for (const course of c.slice(0, 5)) {
          items.push({
            id: `course-${course.id}`,
            action: "New course created",
            course: `${course.code} - ${course.name}`,
            time: timeAgo(course.created_at),
            type: "success",
          });
        }
        for (const usr of u.slice(0, 5)) {
          items.push({
            id: `user-${usr.id}`,
            action: "New user added",
            course: usr.email,
            time: timeAgo(usr.created_at),
            type: "info",
          });
        }

        setActivity(items.slice(0, 6));
      } catch {
        // Keep dashboard usable even if DB read fails.
        if (!mounted) return;
        setCourses([]);
        setUsers([]);
        setPrereqs([]);
        setEnrollments([]);
        setActivity([]);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const totalCourses = courses.length;
  const activeStudents = users.filter((u) => u.role === "student").length;
  const totalPrereqs = prereqs.length;
  const conflictRate = useMemo(() => {
    if (enrollments.length === 0) return 0;
    const conflicts = enrollments.filter((e) => e.status === "dropped" || e.status === "failed").length;
    return Math.round((conflicts / enrollments.length) * 1000) / 10;
  }, [enrollments]);

  const deptOverview = useMemo(() => {
    const prereqCountByCourseId = new Map<string, number>();
    for (const p of prereqs) {
      prereqCountByCourseId.set(p.course_id, (prereqCountByCourseId.get(p.course_id) ?? 0) + 1);
    }

    const agg = new Map<string, { courses: number; prereqs: number }>();
    for (const c of courses) {
      const a = agg.get(c.department) ?? { courses: 0, prereqs: 0 };
      a.courses += 1;
      a.prereqs += prereqCountByCourseId.get(c.id) ?? 0;
      agg.set(c.department, a);
    }

    return Array.from(agg.entries())
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.courses - a.courses)
      .slice(0, 4);
  }, [courses, prereqs]);

  return (
    <DashboardShell role="admin" title="Dashboard" subtitle="Overview of your academic system" userName={user?.full_name ?? "Admin"}>
      <PageContainer>
        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Total Courses"
            value={totalCourses}
            icon={BookOpen}
            trend={{ value: 12, positive: true }}
            gradient="from-violet-500 to-indigo-600"
            delay={0}
          />
          <StatCard
            title="Active Students"
            value={activeStudents}
            icon={Users}
            trend={{ value: 8, positive: true }}
            gradient="from-indigo-500 to-cyan-500"
            delay={0.1}
          />
          <StatCard
            title="Prerequisites"
            value={totalPrereqs}
            icon={GitBranch}
            trend={{ value: 5, positive: true }}
            gradient="from-emerald-500 to-teal-500"
            delay={0.2}
          />
          <StatCard
            title="Conflict Rate"
            value={`${conflictRate}%`}
            icon={AlertTriangle}
            trend={{ value: 1.5, positive: false }}
            gradient="from-amber-500 to-orange-500"
            delay={0.3}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Activity */}
          <AnimatedCard className="lg:col-span-2" delay={0.4} hover={false}>
            <SectionHeader
              title="Recent Activity"
              description="Latest changes across the system"
            />
            <div className="mt-4 space-y-3">
              {activity.map((item, index) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + index * 0.1 }}
                  className="flex items-center gap-3 p-3 rounded-lg hover:bg-neutral-800/50 transition-colors"
                >
                  <div className={`w-2 h-2 rounded-full ${activityColors[item.type]}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white">{item.action}</p>
                    <p className="text-xs text-neutral-500">{item.course}</p>
                  </div>
                  <span className="text-xs text-neutral-500 whitespace-nowrap">{item.time}</span>
                </motion.div>
              ))}
              {activity.length === 0 && (
                <p className="text-sm text-neutral-500">No recent activity available</p>
              )}
            </div>
          </AnimatedCard>

          {/* Quick Stats */}
          <AnimatedCard delay={0.5} hover={false}>
            <SectionHeader title="System Health" />
            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PulsingDot color="bg-emerald-400" />
                  <span className="text-sm text-neutral-300">Database</span>
                </div>
                <span className="text-xs text-emerald-400">Operational</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PulsingDot color="bg-emerald-400" />
                  <span className="text-sm text-neutral-300">Auth Service</span>
                </div>
                <span className="text-xs text-emerald-400">Operational</span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PulsingDot color="bg-amber-400" />
                  <span className="text-sm text-neutral-300">Eligibility Engine</span>
                </div>
                <span className="text-xs text-amber-400">Degraded</span>
              </div>

              <div className="pt-4 mt-4 border-t border-neutral-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-neutral-400">Dependency Coverage</span>
                  <span className="text-sm font-semibold text-white">87%</span>
                </div>
                <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "87%" }}
                    transition={{ duration: 1, delay: 0.8 }}
                    className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 rounded-full"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-neutral-400">Enrollment Success</span>
                  <span className="text-sm font-semibold text-white">94%</span>
                </div>
                <div className="w-full h-2 bg-neutral-800 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "94%" }}
                    transition={{ duration: 1, delay: 1 }}
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
                  />
                </div>
              </div>
            </div>
          </AnimatedCard>
        </div>

        {/* Departments overview */}
        <AnimatedCard delay={0.6} hover={false}>
          <SectionHeader title="Department Overview" description="Courses and prerequisites by department" />
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
            {deptOverview.map((dept, i) => (
              <motion.div
                key={dept.name}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.8 + i * 0.1 }}
                className="p-4 rounded-lg bg-neutral-800/50 border border-neutral-800"
              >
                <p className="text-sm font-medium text-white mb-2">{dept.name}</p>
                <div className="flex items-center gap-4">
                  <div>
                    <p className="text-lg font-bold text-white">{dept.courses}</p>
                    <p className="text-xs text-neutral-500">Courses</p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-violet-400">{dept.prereqs}</p>
                    <p className="text-xs text-neutral-500">Prerequisites</p>
                  </div>
                </div>
              </motion.div>
            ))}
            {deptOverview.length === 0 && (
              <p className="text-sm text-neutral-500">No department data</p>
            )}
          </div>
        </AnimatedCard>
      </PageContainer>
    </DashboardShell>
  );
}
