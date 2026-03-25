"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { CheckCircle, XCircle, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchEnrollments, fetchPrerequisites, fetchStudents } from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Enrollment, Prerequisite, User } from "@/types";

type EligibilityCheckRow = {
  id: string;
  student: string;
  course: string;
  eligible: boolean;
  prerequisites: { name: string; completed: boolean; grade: string | null }[];
};

export default function FacultyEligibilityPage() {
  const { user } = useAuth();
  const [checks, setChecks] = useState<EligibilityCheckRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [enrollments, courses, prereqs] = await Promise.all([
          fetchEnrollments(),
          fetchCourses(),
          fetchPrerequisites(),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const studentIds = Array.from(new Set(enrollments.map((e) => e.student_id)));
        const students = await fetchStudents({ ids: studentIds });
        const studentsById: Record<string, User> = Object.fromEntries(
          students.map((s) => [String(s.id), s])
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

        const visibleEnrollments = enrollments.filter(
          (e) => (!currentSemester || e.semester === currentSemester) && e.status === "enrolled"
        );

        const mapped: EligibilityCheckRow[] = visibleEnrollments
          .map((e) => {
            const student = studentsById[String(e.student_id)];
            const course = coursesById[e.course_id];
            if (!student || student.role !== "student" || !course) return null;

            const result = evaluateEligibility({
              targetCourseId: e.course_id,
              prerequisites: prereqs as unknown as Prerequisite[],
              studentEnrollments: byStudent[e.student_id] ?? [],
              coursesById,
            });

            return {
              id: e.id,
              student: student.full_name,
              course: `${course.code} - ${course.name}`,
              eligible: result.isEligible,
              prerequisites: result.prerequisiteChecks.map((p) => ({
                name: p.prerequisiteName,
                completed: p.completed,
                grade: p.grade,
              })),
            };
          })
          .filter((x): x is EligibilityCheckRow => Boolean(x))
          .slice(0, 20);

        if (!mounted) return;
        setChecks(mapped);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load eligibility checks";
        setError(message);
        setChecks([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const eligibleCount = useMemo(() => checks.filter((e) => e.eligible).length, [checks]);
  const blockedCount = useMemo(() => checks.filter((e) => !e.eligible).length, [checks]);

  return (
    <DashboardShell role="faculty" title="Eligibility" subtitle="Check student eligibility" userName={user?.full_name ?? "Faculty"}>
      <PageContainer>
        <SectionHeader title="Eligibility Checks" description="View prerequisite compliance for your students" />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
          >
            <p className="text-xs text-neutral-500">Total Checks</p>
            <p className="text-xl font-bold text-white">{checks.length}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
          >
            <p className="text-xs text-neutral-500">Eligible</p>
            <p className="text-xl font-bold text-emerald-400">{eligibleCount}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
          >
            <p className="text-xs text-neutral-500">Blocked</p>
            <p className="text-xl font-bold text-red-400">{blockedCount}</p>
          </motion.div>
        </div>

        <div className="space-y-4">
          {checks.map((check, i) => (
            <AnimatedCard key={check.id} delay={0.1 + i * 0.1} hover={false}>
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${check.eligible ? "bg-emerald-500/10" : "bg-red-500/10"}`}>
                    {check.eligible ? (
                      <CheckCircle size={20} className="text-emerald-400" />
                    ) : (
                      <XCircle size={20} className="text-red-400" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{check.student}</p>
                    <p className="text-xs text-neutral-500">{check.course}</p>
                  </div>
                </div>
                <Badge variant={check.eligible ? "success" : "error"}>
                  {check.eligible ? "Eligible" : "Blocked"}
                </Badge>
              </div>

              <div className="mt-4 space-y-2">
                <p className="text-xs font-medium text-neutral-400 uppercase tracking-wider">Prerequisites</p>
                {check.prerequisites.map((prereq, j) => (
                  <div
                    key={j}
                    className="flex items-center justify-between p-2 rounded-lg bg-neutral-800/30"
                  >
                    <div className="flex items-center gap-2">
                      {prereq.completed ? (
                        <CheckCircle size={14} className="text-emerald-400" />
                      ) : (
                        <AlertTriangle size={14} className="text-red-400" />
                      )}
                      <span className="text-sm text-neutral-300">{prereq.name}</span>
                    </div>
                    <span className="text-xs text-neutral-500">
                      {prereq.grade ? `Grade: ${prereq.grade}` : "Not completed"}
                    </span>
                  </div>
                ))}
              </div>
            </AnimatedCard>
          ))}
        </div>

        {error && !loading && (
          <p className="text-sm text-red-400 mt-4">{error}</p>
        )}
      </PageContainer>
    </DashboardShell>
  );
}
