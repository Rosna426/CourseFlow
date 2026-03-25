"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import DashboardShell from "@/components/DashboardShell";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { CheckCircle, XCircle } from "lucide-react";
import {
  fetchCourses,
  fetchEligibilityByStudent,
  fetchEnrollments,
  fetchPrerequisites,
  upsertEligibilityMarks,
} from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Prerequisite } from "@/types";

type CourseEligibilityRow = {
  id: string;
  code: string;
  name: string;
  eligible: boolean;
  prerequisites: { name: string; met: boolean; status?: string | null; grade?: string | null }[];
};

export default function StudentEligibilityPage() {
  const [filter, setFilter] = useState<"all" | "eligible" | "ineligible">("all");
  const { user } = useAuth();
  const [allCourses, setAllCourses] = useState<CourseEligibilityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [prereqs, setPrereqs] = useState<Prerequisite[]>([]);
  const [completedCourseId, setCompletedCourseId] = useState<string>("");
  const [targetCourseId, setTargetCourseId] = useState<string>("");
  const [marks, setMarks] = useState<string>("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitResult, setSubmitResult] = useState<CourseEligibilityRow | null>(null);

  const completedCourseIdSet = useMemo(
    () => new Set((user?.completed_course_ids ?? []).map((id) => String(id))),
    [user?.completed_course_ids]
  );
  const completedCourses = useMemo(
    () => courses.filter((c) => completedCourseIdSet.has(String(c.id))),
    [courses, completedCourseIdSet]
  );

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

        const [allCourses, allPrereqs, enrollments, eligibilityByCourseId] = await Promise.all([
          fetchCourses(),
          fetchPrerequisites(),
          fetchEnrollments({ studentId: user.id }),
          fetchEligibilityByStudent(user.id),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          allCourses.map((c) => [c.id, c])
        );

        const mapped: CourseEligibilityRow[] = allCourses.map((c) => {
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
        setCourses(allCourses);
        setPrereqs(allPrereqs as unknown as Prerequisite[]);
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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setSubmitResult(null);

    if (!user?.id || !completedCourseId || !targetCourseId || !marks.trim()) {
      setSubmitError("Please select a completed course, target course, and marks.");
      return;
    }

    const parsedMarks = Number(marks);
    if (!Number.isFinite(parsedMarks) || parsedMarks < 0) {
      setSubmitError("Marks must be a valid non-negative number.");
      return;
    }

    try {
      setSubmitLoading(true);
      await upsertEligibilityMarks({
        studentId: user.id,
        courseId: completedCourseId,
        marksObtained: parsedMarks,
      });

      const [eligibilityByCourseId, studentEnrollments] = await Promise.all([
        fetchEligibilityByStudent(user.id),
        fetchEnrollments({ studentId: user.id }),
      ]);

      const coursesById: Record<string, Course> = Object.fromEntries(
        courses.map((c) => [c.id, c])
      );

      const result = evaluateEligibility({
        targetCourseId,
        prerequisites: prereqs,
        studentEnrollments,
        coursesById,
        completedCourseIds: user.completed_course_ids,
        eligibilityByCourseId,
      });

      const refreshed: CourseEligibilityRow[] = courses.map((c) => {
        const res = evaluateEligibility({
          targetCourseId: c.id,
          prerequisites: prereqs,
          studentEnrollments,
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

      const targetCourse = coursesById[targetCourseId];
      const eligibilityByPrereqId = new Map(
        result.prerequisiteChecks.map((p) => [
          p.prerequisiteCourseId,
          eligibilityByCourseId[p.prerequisiteCourseId],
        ])
      );

      const derivedPrereqs = result.prerequisiteChecks.map((p) => {
        const eligibility = eligibilityByPrereqId.get(p.prerequisiteCourseId);
        const status = eligibility?.status?.toLowerCase() ?? null;
        const met = status
          ? status === "completed" || status === "passed" || status === "eligible"
          : p.completed;

        return {
          name: p.prerequisiteName,
          met,
          status: eligibility?.status ?? null,
          grade: eligibility?.grade ?? null,
        };
      });

      const derivedEligible = derivedPrereqs.length === 0
        ? result.isEligible
        : derivedPrereqs.every((p) => p.met);

      setSubmitResult({
        id: targetCourseId,
        code: targetCourse?.code ?? targetCourseId,
        name: targetCourse?.name ?? "",
        eligible: derivedEligible,
        prerequisites: derivedPrereqs,
      });
      setAllCourses(refreshed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to submit marks";
      setSubmitError(message);
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <DashboardShell role="student" title="Eligibility" subtitle="Check your course eligibility" userName={user?.full_name ?? "Student"}>
      <PageContainer>
        <SectionHeader title="Eligibility Check" description="See which courses you can enroll in next" />

        <AnimatedCard delay={0.05} hover={false}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Completed course</label>
                <select
                  value={completedCourseId}
                  onChange={(e) => setCompletedCourseId(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                >
                  <option value="">Select course</option>
                  {completedCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Marks</label>
                <input
                  type="number"
                  min={0}
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                  placeholder="e.g. 78"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Target course</label>
                <select
                  value={targetCourseId}
                  onChange={(e) => setTargetCourseId(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                >
                  <option value="">Select target</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} - {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={submitLoading}
                className="px-4 py-2 rounded-lg text-sm font-semibold bg-violet-600 text-white disabled:opacity-60"
              >
                {submitLoading ? "Saving..." : "Save marks & check eligibility"}
              </button>
              {submitError && <span className="text-sm text-red-400">{submitError}</span>}
            </div>

            {submitResult && (
              <div className="mt-2 rounded-lg border border-neutral-800 bg-neutral-900/60 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-white font-semibold">
                      {submitResult.code} - {submitResult.name}
                    </p>
                  </div>
                  <Badge variant={submitResult.eligible ? "success" : "error"}>
                    {submitResult.eligible ? "Eligible" : "Not Eligible"}
                  </Badge>
                </div>
                <div className="mt-3 space-y-2">
                  {submitResult.prerequisites.length === 0 && (
                    <div className="text-xs text-neutral-500">No prerequisites for this course.</div>
                  )}
                  {submitResult.prerequisites.map((p, idx) => {
                    const statusLabel = p.status
                      ? p.status.toLowerCase() === "eligible"
                        ? "Eligible"
                        : p.status.toLowerCase() === "ineligible"
                          ? "Ineligible"
                          : p.status
                      : "—";

                    return (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className={p.met ? "text-emerald-400" : "text-red-400"}>
                        {p.met ? "Met" : "Missing"}
                      </span>
                      <span className="text-neutral-300">{p.name}</span>
                      <span className="text-neutral-500">
                        {statusLabel} {p.grade ? `(${p.grade})` : ""}
                      </span>
                    </div>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
        </AnimatedCard>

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
