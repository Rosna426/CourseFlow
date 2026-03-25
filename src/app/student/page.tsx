"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import StatCard from "@/components/StatCard";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import DataTable from "@/components/DataTable";
import { BookOpen, CheckCircle, GitBranch, TrendingUp, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchEligibilityByStudent, fetchEnrollments, fetchPrerequisites } from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import { gradeToPoints, pointsToGpa } from "@/lib/grades";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Prerequisite } from "@/types";

type CurrentCourseRow = {
  id: string;
  code: string;
  name: string;
  department: string;
  grade: string | null;
};

type UpcomingEligibilityRow = {
  id: string;
  course: string;
  eligible: boolean;
  reason: string;
};

type CompletedCourseRow = {
  id: string;
  course: string;
  grade: string;
  semester: string;
};

export default function StudentDashboard() {
  const { user } = useAuth();
  const [currentCourses, setCurrentCourses] = useState<CurrentCourseRow[]>([]);
  const [upcomingEligibility, setUpcomingEligibility] = useState<UpcomingEligibilityRow[]>([]);
  const [completedCourses, setCompletedCourses] = useState<CompletedCourseRow[]>([]);
  const [stats, setStats] = useState({
    enrolledCount: 0,
    completedCount: 0,
    prereqMetText: "0/0",
    gpaText: "—",
    completedCredits: 0,
  });

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!user?.id) return;

      try {
        const [courses, prereqs, enrollments, eligibilityByCourseId] = await Promise.all([
          fetchCourses(),
          fetchPrerequisites(),
          fetchEnrollments({ studentId: user.id }),
          fetchEligibilityByStudent(user.id),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const enrolled = enrollments.filter((e) => e.status === "enrolled");
        const completed = enrollments.filter((e) => e.status === "completed");
        const completedIds = user.completed_course_ids ?? [];

        const current: CurrentCourseRow[] = enrolled
          .map((e) => {
            const c = coursesById[e.course_id];
            if (!c) return null;
            return {
              id: e.id,
              code: c.code,
              name: c.name,
              department: c.department,
              grade: e.grade ?? null,
            };
          })
          .filter((x): x is CurrentCourseRow => Boolean(x))
          .slice(0, 6);

        const completedRows: CompletedCourseRow[] = completedIds
          .map((courseId) => {
            const c = coursesById[String(courseId)];
            if (!c) return null;
            return {
              id: `${courseId}`,
              course: `${c.code} - ${c.name}`,
              grade: "—",
              semester: c.semester ?? "",
            };
          })
          .filter((x): x is CompletedCourseRow => Boolean(x))
          .slice(0, 10);

        // Upcoming eligibility: first 3 courses not currently enrolled.
        const enrolledCourseIds = new Set(enrolled.map((e) => e.course_id));
        const upcoming = courses
          .filter((c) => !enrolledCourseIds.has(c.id))
          .slice(0, 3)
          .map((c) => {
            const res = evaluateEligibility({
              targetCourseId: c.id,
              prerequisites: prereqs as unknown as Prerequisite[],
              studentEnrollments: enrollments,
              coursesById,
              completedCourseIds: completedIds,
              eligibilityByCourseId,
            });
            const reason = res.isEligible
              ? "All prerequisites met"
              : res.missingPrerequisites.length > 0
              ? `Missing: ${res.missingPrerequisites[0]}`
              : "Missing prerequisites";
            return {
              id: c.id,
              course: `${c.code} - ${c.name}`,
              eligible: res.isEligible,
              reason,
            };
          });

        // GPA + credits from completed enrollments
        const completedCourseCredits = completedIds
          .map((courseId) => coursesById[String(courseId)]?.credits ?? 0)
          .filter((n) => typeof n === "number");
        const completedCredits = completedCourseCredits.reduce((s, c) => s + c, 0);

        const points = completed
          .map((e) => gradeToPoints(e.grade))
          .filter((p): p is number => typeof p === "number");
        const gpa = pointsToGpa(points);

        // Prerequisites met: count completed checks across all courses with prereqs.
        const coursesWithPrereqs = Array.from(new Set((prereqs as Prerequisite[]).map((p) => p.course_id)));
        let met = 0;
        let total = 0;
        for (const courseId of coursesWithPrereqs) {
          const res = evaluateEligibility({
            targetCourseId: courseId,
            prerequisites: prereqs as unknown as Prerequisite[],
            studentEnrollments: enrollments,
            coursesById,
            completedCourseIds: completedIds,
            eligibilityByCourseId,
          });
          total += res.prerequisiteChecks.filter((c) => c.mandatory).length;
          met += res.prerequisiteChecks.filter((c) => c.mandatory && c.completed).length;
        }

        if (!mounted) return;
        setCurrentCourses(current);
        setUpcomingEligibility(upcoming);
        setCompletedCourses(completedRows);
        setStats({
          enrolledCount: enrolled.length,
          completedCount: completedIds.length,
          prereqMetText: `${met}/${total}`,
          gpaText: gpa !== null ? String(gpa) : "—",
          completedCredits,
        });
      } catch {
        if (!mounted) return;
        setCurrentCourses([]);
        setUpcomingEligibility([]);
        setCompletedCourses([]);
        setStats({ enrolledCount: 0, completedCount: 0, prereqMetText: "0/0", gpaText: "—", completedCredits: 0 });
      }
    })();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  return (
    <DashboardShell role="student" title="Dashboard" subtitle="Your academic overview" userName={user?.full_name ?? "Student"}>
      <PageContainer>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Enrolled Courses"
            value={stats.enrolledCount}
            icon={BookOpen}
            gradient="from-violet-500 to-indigo-600"
            delay={0}
          />
          <StatCard
            title="Completed"
            value={stats.completedCount}
            icon={CheckCircle}
            gradient="from-emerald-500 to-teal-500"
            delay={0.1}
          />
          <StatCard
            title="Prerequisites Met"
            value={stats.prereqMetText}
            icon={GitBranch}
            gradient="from-indigo-500 to-cyan-500"
            delay={0.2}
          />
          <StatCard
            title="GPA"
            value={stats.gpaText}
            icon={TrendingUp}
            trend={{ value: 0.2, positive: true }}
            gradient="from-amber-500 to-orange-500"
            delay={0.3}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Current Courses */}
          <AnimatedCard delay={0.4} hover={false}>
            <SectionHeader title="Current Courses" description="Spring 2026 semester" />
            <div className="mt-4 space-y-3">
              {currentCourses.map((course, i) => (
                <motion.div
                  key={course.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-neutral-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-violet-600/20 to-indigo-600/20 border border-violet-500/30 flex items-center justify-center">
                      <span className="text-xs font-bold text-violet-400">{course.code.slice(0, 2)}</span>
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">{course.code} - {course.name}</p>
                      <p className="text-xs text-neutral-500">{course.department}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-bold text-white">{course.grade ?? "—"}</span>
                    <p className="text-xs text-neutral-500">Current</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </AnimatedCard>

          {/* Upcoming Eligibility */}
          <AnimatedCard delay={0.5} hover={false}>
            <SectionHeader title="Next Semester Eligibility" description="Can you enroll in these courses?" />
            <div className="mt-4 space-y-3">
              {upcomingEligibility.map((item, i) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.6 + i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-neutral-800/50 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    {item.eligible ? (
                      <CheckCircle size={18} className="text-emerald-400" />
                    ) : (
                      <Clock size={18} className="text-amber-400" />
                    )}
                    <div>
                      <p className="text-sm font-medium text-white">{item.course}</p>
                      <p className="text-xs text-neutral-500">{item.reason}</p>
                    </div>
                  </div>
                  <Badge variant={item.eligible ? "success" : "warning"}>
                    {item.eligible ? "Eligible" : "Pending"}
                  </Badge>
                </motion.div>
              ))}
            </div>
          </AnimatedCard>
        </div>

        <AnimatedCard delay={0.7} hover={false}>
          <SectionHeader title="Completed Courses" description="Courses you have finished with grades" />
          <div className="mt-4">
            <DataTable
              keyField="id"
              data={completedCourses}
              emptyMessage="No completed courses yet"
              columns={[
                { key: "course", label: "Course" },
                { key: "grade", label: "Grade" },
                { key: "semester", label: "Semester" },
              ]}
            />
          </div>
        </AnimatedCard>

        {/* Academic Progress */}
        <AnimatedCard delay={0.6} hover={false}>
          <SectionHeader title="Degree Progress" description="Overall completion status" />
          <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { label: "Core Courses", completed: 8, total: 12, color: "from-violet-500 to-indigo-500" },
              { label: "Electives", completed: 3, total: 6, color: "from-indigo-500 to-cyan-500" },
              { label: "Labs", completed: 1, total: 3, color: "from-emerald-500 to-teal-500" },
              { label: "Total Credits", completed: stats.completedCredits, total: 120, color: "from-amber-500 to-orange-500" },
            ].map((item, i) => {
              const pct = Math.round((item.completed / item.total) * 100);
              return (
                <motion.div
                  key={item.label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 + i * 0.1 }}
                  className="p-4 rounded-lg bg-neutral-800/50 border border-neutral-800"
                >
                  <p className="text-xs text-neutral-500 mb-1">{item.label}</p>
                  <p className="text-lg font-bold text-white">{item.completed}/{item.total}</p>
                  <div className="w-full h-2 bg-neutral-700 rounded-full overflow-hidden mt-2">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, delay: 0.8 + i * 0.1 }}
                      className={`h-full bg-gradient-to-r ${item.color} rounded-full`}
                    />
                  </div>
                  <p className="text-xs text-neutral-500 mt-1">{pct}% complete</p>
                </motion.div>
              );
            })}
          </div>
        </AnimatedCard>
      </PageContainer>
    </DashboardShell>
  );
}
