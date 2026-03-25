"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { CheckCircle, XCircle } from "lucide-react";
import { fetchCourses, fetchEligibilityByStudent, fetchEnrollments, fetchPrerequisites } from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Prerequisite } from "@/types";

type CourseEligibilityRow = {
  id: string;
  code: string;
  name: string;
  eligible: boolean;
  prerequisites: { name: string; met: boolean }[];
};

export default function StudentEligibilityPage() {
  const [filter, setFilter] = useState<"all" | "eligible" | "ineligible">("all");
  const { user } = useAuth();
  const [allCourses, setAllCourses] = useState<CourseEligibilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!user?.id) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const [courses, prereqs, enrollments, eligibilityByCourseId] = await Promise.all([
          fetchCourses(),
          fetchPrerequisites(),
          fetchEnrollments({ studentId: user.id }),
          fetchEligibilityByStudent(user.id),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const mapped: CourseEligibilityRow[] = courses.map((c) => {
          const res = evaluateEligibility({
            targetCourseId: c.id,
            prerequisites: prereqs as unknown as Prerequisite[],
            studentEnrollments: enrollments,
            coursesById,
            completedCourseIds: user.completed_course_ids,
              eligibilityByCourseId,
          });

          return {
            id: c.id,
            code: c.code,
            name: c.name,
            eligible: res.isEligible,
            prerequisites: res.prerequisiteChecks.map((p) => ({
              name: p.prerequisiteName,
              met: p.completed,
            })),
          };
        });

        if (!mounted) return;
        setAllCourses(mapped);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load eligibility";
        setError(message);
        setAllCourses([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const filtered = useMemo(() => allCourses.filter((c) => {
    if (filter === "eligible") return c.eligible;
    if (filter === "ineligible") return !c.eligible;
    return true;
  }), [allCourses, filter]);

  return (
    <DashboardShell role="student" title="Eligibility" subtitle="Check your course eligibility" userName={user?.full_name ?? "Student"}>
      <PageContainer>
        <SectionHeader title="Eligibility Check" description="See which courses you can enroll in next" />

        <div className="flex items-center gap-3">
          {(["all", "eligible", "ineligible"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === f
                  ? "bg-violet-600 text-white"
                  : "bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white"
              }`}
            >
              {f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((course, i) => (
            <AnimatedCard key={course.id} delay={0.1 + i * 0.1}>
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-violet-400">{course.code}</span>
                    <Badge variant={course.eligible ? "success" : "error"}>
                      {course.eligible ? "Eligible" : "Not Eligible"}
                    </Badge>
                  </div>
                  <p className="text-sm font-medium text-white mt-1">{course.name}</p>
                </div>
                {course.eligible ? (
                  <CheckCircle size={20} className="text-emerald-400" />
                ) : (
                  <XCircle size={20} className="text-red-400" />
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs text-neutral-500 font-medium uppercase tracking-wider">Prerequisites</p>
                {course.prerequisites.map((prereq, j) => (
                  <div key={j} className="flex items-center gap-2 text-sm">
                    {prereq.met ? (
                      <CheckCircle size={14} className="text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle size={14} className="text-red-400 shrink-0" />
                    )}
                    <span className={prereq.met ? "text-neutral-300" : "text-neutral-500"}>
                      {prereq.name}
                    </span>
                  </div>
                ))}
              </div>
            </AnimatedCard>
          ))}
          {filtered.length === 0 && (
            <p className="text-sm text-neutral-500">
              {loading ? "Loading…" : error ? error : "No courses to display"}
            </p>
          )}
        </div>
      </PageContainer>
    </DashboardShell>
  );
}
