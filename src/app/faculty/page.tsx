"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import StatCard from "@/components/StatCard";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader } from "@/components/ui";
import { Badge } from "@/components/ui";
import { BookOpen, Users, GitBranch, Clock, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchEnrollments, fetchPrerequisites, fetchStudents } from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Enrollment, Prerequisite, User } from "@/types";

const statusColors: Record<string, "success" | "error" | "warning" | "info"> = {
  eligible: "success",
  blocked: "error",
  pending: "warning",
  urgent: "error",
  upcoming: "info",
  scheduled: "success",
};

type RecentRow = { id: string; name: string; course: string; status: "eligible" | "blocked"; action: string };
type DeadlineRow = { id: string; title: string; date: string; status: "urgent" | "upcoming" | "scheduled" };

export default function FacultyDashboard() {
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [prereqs, setPrereqs] = useState<Prerequisite[]>([]);
  const [users, setUsers] = useState<User[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [c, e, p] = await Promise.all([
          fetchCourses(),
          fetchEnrollments(),
          fetchPrerequisites(),
        ]);

        const studentIds = Array.from(new Set(e.map((x) => x.student_id)));
        const u = await fetchStudents({ ids: studentIds });
        if (!mounted) return;
        setCourses(c);
        setEnrollments(e);
        setPrereqs(p);
        setUsers(u);
      } catch {
        if (!mounted) return;
        setCourses([]);
        setEnrollments([]);
        setPrereqs([]);
        setUsers([]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const coursesById = useMemo(() => Object.fromEntries(courses.map((c) => [c.id, c] as const)), [courses]);
  const usersById = useMemo(() => Object.fromEntries(users.map((u) => [String(u.id), u] as const)), [users]);

  const visibleCourses = useMemo(() => {
    if (!user?.department) return courses;
    return courses.filter((c) => c.department === user.department);
  }, [courses, user?.department]);

  const semesterCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of enrollments) m.set(e.semester, (m.get(e.semester) ?? 0) + 1);
    return m;
  }, [enrollments]);

  const currentSemester = useMemo(
    () => Array.from(semesterCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "",
    [semesterCounts]
  );

  const visibleCourseIds = useMemo(() => new Set(visibleCourses.map((c) => c.id)), [visibleCourses]);

  const visibleEnrollments = useMemo(
    () =>
      enrollments.filter(
        (e) => (!currentSemester || e.semester === currentSemester) && visibleCourseIds.has(e.course_id)
      ),
    [enrollments, currentSemester, visibleCourseIds]
  );

  const enrolledStudentsCount = useMemo(
    () => visibleEnrollments.filter((e) => e.status === "enrolled").length,
    [visibleEnrollments]
  );

  const prereqsSetCount = useMemo(
    () => prereqs.filter((p) => visibleCourseIds.has(p.course_id)).length,
    [prereqs, visibleCourseIds]
  );

  const byStudent = useMemo(() => {
    const m: Record<string, Enrollment[]> = {};
    for (const e of enrollments) {
      m[e.student_id] = m[e.student_id] ?? [];
      m[e.student_id].push(e);
    }
    return m;
  }, [enrollments]);

  const eligibilityIssuesCount = useMemo(() => {
    let issues = 0;
    for (const e of visibleEnrollments) {
      if (e.status !== "enrolled") continue;
      const res = evaluateEligibility({
        targetCourseId: e.course_id,
        prerequisites: prereqs as unknown as Prerequisite[],
        studentEnrollments: byStudent[e.student_id] ?? [],
        coursesById,
      });
      if (!res.isEligible) issues += 1;
    }
    return issues;
  }, [visibleEnrollments, prereqs, byStudent, coursesById]);

  const recentStudents: RecentRow[] = useMemo(() => {
    const rows: RecentRow[] = [];
    for (const e of visibleEnrollments) {
      if (e.status !== "enrolled") continue;
      const student = usersById[String(e.student_id)];
      const course = coursesById[e.course_id];
      if (!student || student.role !== "student" || !course) continue;

      const res = evaluateEligibility({
        targetCourseId: e.course_id,
        prerequisites: prereqs as unknown as Prerequisite[],
        studentEnrollments: byStudent[e.student_id] ?? [],
        coursesById,
      });
      rows.push({
        id: e.id,
        name: student.full_name,
        course: course.code,
        status: res.isEligible ? "eligible" : "blocked",
        action: res.isEligible ? "Enrolled" : "Missing prerequisites",
      });
      if (rows.length >= 4) break;
    }
    return rows;
  }, [visibleEnrollments, usersById, coursesById, prereqs, byStudent]);

  const upcomingDeadlines: DeadlineRow[] = useMemo(() => {
    // No deadlines table in DB; derive a lightweight list from recently created courses.
    const rows: DeadlineRow[] = visibleCourses
      .slice(0, 4)
      .map((c, idx) => ({
        id: c.id,
        title: `${c.code} course update`,
        date: new Date(c.created_at).toLocaleDateString(),
        status: idx === 0 ? "urgent" : idx < 3 ? "upcoming" : "scheduled",
      }));
    return rows;
  }, [visibleCourses]);

  const courseProgress = useMemo(() => {
    const countByCourse = new Map<string, number>();
    for (const e of visibleEnrollments) {
      if (e.status !== "enrolled") continue;
      countByCourse.set(e.course_id, (countByCourse.get(e.course_id) ?? 0) + 1);
    }
    const items = visibleCourses
      .map((c) => ({
        code: c.code,
        name: c.name,
        enrolled: countByCourse.get(c.id) ?? 0,
      }))
      .sort((a, b) => b.enrolled - a.enrolled)
      .slice(0, 3);
    const max = Math.max(1, ...items.map((i) => i.enrolled));
    return items.map((i) => ({ ...i, pct: Math.round((i.enrolled / max) * 100) }));
  }, [visibleCourses, visibleEnrollments]);

  return (
    <DashboardShell role="faculty" title="Dashboard" subtitle="Faculty overview" userName={user?.full_name ?? "Faculty"}>
      <PageContainer>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="My Courses"
            value={visibleCourses.length}
            icon={BookOpen}
            gradient="from-violet-500 to-indigo-600"
            delay={0}
          />
          <StatCard
            title="Enrolled Students"
            value={enrolledStudentsCount}
            icon={Users}
            trend={{ value: 12, positive: true }}
            gradient="from-indigo-500 to-cyan-500"
            delay={0.1}
          />
          <StatCard
            title="Prerequisites Set"
            value={prereqsSetCount}
            icon={GitBranch}
            gradient="from-emerald-500 to-teal-500"
            delay={0.2}
          />
          <StatCard
            title="Eligibility Issues"
            value={eligibilityIssuesCount}
            icon={AlertTriangle}
            gradient="from-amber-500 to-orange-500"
            delay={0.3}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Recent Student Activity */}
          <AnimatedCard delay={0.4} hover={false}>
            <SectionHeader title="Recent Student Activity" description="Latest eligibility checks and enrollments" />
            <div className="mt-4 space-y-3">
              {recentStudents.map((student, i) => (
                <motion.div
                  key={student.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-neutral-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white">
                      {student.name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{student.name}</p>
                      <p className="text-xs text-neutral-500">{student.course}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <Badge variant={statusColors[student.status]}>{student.status}</Badge>
                    <p className="text-xs text-neutral-500 mt-1">{student.action}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </AnimatedCard>

          {/* Upcoming Deadlines */}
          <AnimatedCard delay={0.5} hover={false}>
            <SectionHeader title="Upcoming Deadlines" description="Important dates and tasks" />
            <div className="mt-4 space-y-3">
              {upcomingDeadlines.map((deadline, i) => (
                <motion.div
                  key={deadline.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.6 + i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-neutral-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Clock size={16} className="text-neutral-500" />
                    <div>
                      <p className="text-sm font-medium text-white">{deadline.title}</p>
                      <p className="text-xs text-neutral-500">{deadline.date}</p>
                    </div>
                  </div>
                  <Badge variant={statusColors[deadline.status]}>{deadline.status}</Badge>
                </motion.div>
              ))}
            </div>
          </AnimatedCard>
        </div>

        {/* Course progress */}
        <AnimatedCard delay={0.6} hover={false}>
          <SectionHeader title="Course Enrollment Progress" description="Enrollment status for your courses" />
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            {courseProgress.map((course, i) => {
              const pct = course.pct;
              return (
                <motion.div
                  key={course.code}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 + i * 0.1 }}
                  className="p-4 rounded-lg bg-neutral-800/50 border border-neutral-800"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-white">{course.code}</span>
                    <span className="text-xs text-neutral-500">{pct}%</span>
                  </div>
                  <p className="text-xs text-neutral-400 mb-3">{course.name}</p>
                  <div className="w-full h-2 bg-neutral-700 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, delay: 0.8 + i * 0.1 }}
                      className="h-full bg-gradient-to-r from-violet-500 to-indigo-500 rounded-full"
                    />
                  </div>
                    <p className="text-xs text-neutral-500 mt-2">{course.enrolled} students</p>
                </motion.div>
              );
            })}
          </div>
        </AnimatedCard>
      </PageContainer>
    </DashboardShell>
  );
}
