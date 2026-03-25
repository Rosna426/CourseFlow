"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import StatCard from "@/components/StatCard";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader } from "@/components/ui";
import DataTable from "@/components/DataTable";
import { AlertTriangle, CheckCircle, GitBranch } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchEnrollments, fetchPrerequisites, fetchStudents } from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import type { Course, Enrollment, Prerequisite } from "@/types";

type DeptRow = { name: string; eligible: number; ineligible: number; total: number };
type ChainRow = { chain: string; depth: number };
type RequiredRow = { course: string; required: number };
type StudentCompletionRow = {
  studentId: string;
  studentName: string;
  completedCourses: string;
  blockedCourses: string;
};

export default function AdminReportsPage() {
  const [departmentData, setDepartmentData] = useState<DeptRow[]>([]);
  const [topChains, setTopChains] = useState<ChainRow[]>([]);
  const [mostRequired, setMostRequired] = useState<RequiredRow[]>([]);
  const [studentCompletionRows, setStudentCompletionRows] = useState<StudentCompletionRow[]>([]);
  const [metrics, setMetrics] = useState({
    eligibilityRate: 0,
    avgPrereqsPerCourse: 0,
    blockedStudents: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [courses, prereqs, enrollments] = await Promise.all([
          fetchCourses(),
          fetchPrerequisites(),
          fetchEnrollments(),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const semesterCounts = new Map<string, number>();
        for (const e of enrollments) {
          semesterCounts.set(e.semester, (semesterCounts.get(e.semester) ?? 0) + 1);
        }
        const currentSemester = Array.from(semesterCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";

        const byStudent: Record<string, Enrollment[]> = {};
        for (const e of enrollments) {
          byStudent[e.student_id] = byStudent[e.student_id] ?? [];
          byStudent[e.student_id].push(e);
        }

        const checks = enrollments.filter(
          (e) => (!currentSemester || e.semester === currentSemester) && e.status === "enrolled"
        );

        const deptAgg = new Map<string, { eligible: number; ineligible: number; total: number }>();

        let eligibleCount = 0;
        const blockedStudentIds = new Set<string | number>();

        for (const e of checks) {
          const course = coursesById[e.course_id];
          const dept = course?.department ?? "Unknown";
          const result = evaluateEligibility({
            targetCourseId: e.course_id,
            prerequisites: prereqs as unknown as Prerequisite[],
            studentEnrollments: byStudent[e.student_id] ?? [],
            coursesById,
          });

          const agg = deptAgg.get(dept) ?? { eligible: 0, ineligible: 0, total: 0 };
          agg.total += 1;
          if (result.isEligible) {
            agg.eligible += 1;
            eligibleCount += 1;
          } else {
            agg.ineligible += 1;
            blockedStudentIds.add(e.student_id);
          }
          deptAgg.set(dept, agg);
        }

        const totalChecks = checks.length;
        const eligibilityRate = totalChecks > 0 ? (eligibleCount / totalChecks) * 100 : 0;
        const avgPrereqsPerCourse = courses.length > 0 ? prereqs.length / courses.length : 0;

        const deptRows: DeptRow[] = Array.from(deptAgg.entries())
          .map(([name, v]) => ({ name, ...v }))
          .sort((a, b) => b.total - a.total);

        // Most required courses (how many dependents each course has)
        const requiredCounts = new Map<string, number>();
        for (const p of prereqs as Prerequisite[]) {
          requiredCounts.set(
            p.prerequisite_course_id,
            (requiredCounts.get(p.prerequisite_course_id) ?? 0) + 1
          );
        }
        const requiredRows: RequiredRow[] = Array.from(requiredCounts.entries())
          .map(([courseId, required]) => {
            const course = coursesById[courseId];
            return {
              course: course ? `${course.code} - ${course.name}` : courseId,
              required,
            };
          })
          .sort((a, b) => b.required - a.required)
          .slice(0, 4);

        // Top prerequisite chains (depth-limited DFS)
        const outgoing = new Map<string, string[]>();
        for (const p of prereqs as Prerequisite[]) {
          const from = p.prerequisite_course_id;
          const to = p.course_id;
          const list = outgoing.get(from) ?? [];
          list.push(to);
          outgoing.set(from, list);
        }

        const MAX_DEPTH = 6;
        const paths: string[][] = [];

        const dfs = (node: string, path: string[], seen: Set<string>) => {
          if (path.length >= MAX_DEPTH) {
            paths.push(path);
            return;
          }
          const next = outgoing.get(node) ?? [];
          if (next.length === 0) {
            paths.push(path);
            return;
          }
          for (const n of next) {
            if (seen.has(n)) continue;
            seen.add(n);
            dfs(n, [...path, n], seen);
            seen.delete(n);
          }
        };

        for (const start of Array.from(outgoing.keys())) {
          dfs(start, [start], new Set([start]));
        }

        const chainRows: ChainRow[] = paths
          .map((p) => {
            const codes = p.map((id) => coursesById[id]?.code ?? id);
            return { chain: codes.join(" → "), depth: p.length };
          })
          .sort((a, b) => b.depth - a.depth)
          .filter((row, idx, arr) => arr.findIndex((r) => r.chain === row.chain) === idx)
          .slice(0, 4);

        const studentIds = Array.from(new Set(enrollments.map((e) => e.student_id)));
        const students = await fetchStudents({ ids: studentIds });
        const studentsById: Record<string, { completed_course_ids?: number[]; name: string }> = Object.fromEntries(
          students.map((s) => [
            String(s.id),
            { completed_course_ids: s.completed_course_ids, name: s.full_name },
          ])
        );

        const completionRows: StudentCompletionRow[] = Object.entries(byStudent)
          .map(([studentId, studentEnrollments]) => {
            const studentInfo = studentsById[String(studentId)];
            const completedIds = studentInfo?.completed_course_ids ?? [];
            const completedCourses = completedIds
              .map((id) => {
                const course = coursesById[String(id)];
                return course ? `${course.code} - ${course.name}` : String(id);
              })
              .join(", ");

            const currentEnrollments = studentEnrollments.filter(
              (e) => (!currentSemester || e.semester === currentSemester) && e.status === "enrolled"
            );
            const blocked = currentEnrollments
              .filter((e) => {
                const res = evaluateEligibility({
                  targetCourseId: e.course_id,
                  prerequisites: prereqs as unknown as Prerequisite[],
                  studentEnrollments,
                  coursesById,
                });
                return !res.isEligible;
              })
              .map((e) => coursesById[e.course_id]?.code ?? e.course_id)
              .join(", ");

            return {
              studentId,
              studentName: studentInfo?.name ?? "Unknown",
              completedCourses: completedCourses || "—",
              blockedCourses: blocked || "—",
            };
          })
          .sort((a, b) => a.studentId.localeCompare(b.studentId));

        if (!mounted) return;
        setDepartmentData(deptRows);
        setMostRequired(requiredRows);
        setTopChains(chainRows);
        setStudentCompletionRows(completionRows);
        setMetrics({
          eligibilityRate,
          avgPrereqsPerCourse,
          blockedStudents: blockedStudentIds.size,
        });
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load reports";
        setError(message);
        setDepartmentData([]);
        setTopChains([]);
        setMostRequired([]);
        setStudentCompletionRows([]);
        setMetrics({ eligibilityRate: 0, avgPrereqsPerCourse: 0, blockedStudents: 0 });
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <DashboardShell role="admin" title="Reports" subtitle="Analytics and system reports" userName="Admin User">
      <PageContainer>
        <SectionHeader
          title="System Reports"
          description="View analytics across departments and courses"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <StatCard
            title="Eligibility Rate"
            value={`${metrics.eligibilityRate.toFixed(1)}%`}
            icon={CheckCircle}
            gradient="from-emerald-500 to-teal-500"
            delay={0}
          />
          <StatCard
            title="Avg Prerequisites/Course"
            value={metrics.avgPrereqsPerCourse.toFixed(1)}
            icon={GitBranch}
            gradient="from-violet-500 to-indigo-600"
            delay={0.1}
          />
          <StatCard
            title="Blocked Students"
            value={metrics.blockedStudents}
            icon={AlertTriangle}
            gradient="from-red-500 to-rose-500"
            delay={0.2}
          />
        </div>

        <AnimatedCard delay={0.3} hover={false}>
          <SectionHeader title="Department Eligibility" description="Eligible vs ineligible students by department" />
          <div className="mt-6 space-y-4">
            {departmentData.map((dept, i) => {
              const pct = Math.round((dept.eligible / dept.total) * 100);
              return (
                <motion.div
                  key={dept.name}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.1 }}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-white">{dept.name}</span>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-emerald-400">{dept.eligible} eligible</span>
                      <span className="text-red-400">{dept.ineligible} blocked</span>
                      <span className="text-neutral-500">{pct}%</span>
                    </div>
                  </div>
                  <div className="w-full h-3 bg-neutral-800 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.8, delay: 0.5 + i * 0.1 }}
                      className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
                    />
                  </div>
                </motion.div>
              );
            })}
          </div>
        </AnimatedCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <AnimatedCard delay={0.5} hover={false}>
            <SectionHeader title="Top Prerequisite Chains" />
            <div className="mt-4 space-y-3">
              {topChains.map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.6 + i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/50"
                >
                  <span className="text-sm text-neutral-300 font-mono">{item.chain}</span>
                  <span className="text-xs text-violet-400 font-medium">Depth: {item.depth}</span>
                </motion.div>
              ))}
              {topChains.length === 0 && (
                <p className="text-sm text-neutral-500">{loading ? "Loading…" : "No chains found"}</p>
              )}
            </div>
          </AnimatedCard>

          <AnimatedCard delay={0.6} hover={false}>
            <SectionHeader title="Most Required Courses" />
            <div className="mt-4 space-y-3">
              {mostRequired.map((item, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.7 + i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/50"
                >
                  <span className="text-sm text-neutral-300">{item.course}</span>
                  <span className="text-xs bg-violet-500/10 text-violet-400 px-2 py-1 rounded-full">
                    {item.required} dependents
                  </span>
                </motion.div>
              ))}
              {mostRequired.length === 0 && (
                <p className="text-sm text-neutral-500">{loading ? "Loading…" : "No data"}</p>
              )}
            </div>
          </AnimatedCard>
        </div>

        <AnimatedCard delay={0.7} hover={false}>
          <SectionHeader
            title="Completed Courses by Student"
            description="Completed courses per student and any blocked current enrollments"
          />
          <div className="mt-6">
            <DataTable
              keyField="studentId"
              data={studentCompletionRows}
              emptyMessage={loading ? "Loading..." : "No student data available"}
              columns={[
                { key: "studentName", label: "Student Name" },
                { key: "studentId", label: "Student ID" },
                { key: "completedCourses", label: "Completed Courses" },
                { key: "blockedCourses", label: "Blocked Enrollments" },
              ]}
            />
          </div>
        </AnimatedCard>

        {error && !loading && (
          <p className="text-sm text-red-400 mt-4">{error}</p>
        )}
      </PageContainer>
    </DashboardShell>
  );
}


