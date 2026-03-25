"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import DashboardShell from "@/components/DashboardShell";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { CheckCircle, XCircle, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";
import {
  fetchCourses,
  fetchEligibilityByStudent,
  fetchEnrollments,
  fetchPrerequisites,
  fetchStudents,
  upsertEligibilityMarks,
} from "@/lib/db";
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

  const [students, setStudents] = useState<User[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [prereqs, setPrereqs] = useState<Prerequisite[]>([]);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [completedCourseId, setCompletedCourseId] = useState<string>("");
  const [targetCourseId, setTargetCourseId] = useState<string>("");
  const [marks, setMarks] = useState<string>("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitResult, setSubmitResult] = useState<EligibilityCheckRow | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [enrollments, allCourses, allPrereqs, allStudents] = await Promise.all([
          fetchEnrollments(),
          fetchCourses(),
          fetchPrerequisites(),
          fetchStudents(),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          allCourses.map((c) => [c.id, c])
        );

        const studentsById: Record<string, User> = Object.fromEntries(
          allStudents.map((s) => [String(s.id), s])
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
              completedCourseIds: student.completed_course_ids,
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
        setCourses(allCourses);
        setPrereqs(allPrereqs as unknown as Prerequisite[]);
        setStudents(allStudents);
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

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setSubmitResult(null);

    if (!selectedStudentId || !completedCourseId || !targetCourseId || !marks.trim()) {
      setSubmitError("Please select a student, completed course, target course, and marks.");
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
        studentId: selectedStudentId,
        courseId: completedCourseId,
        marksObtained: parsedMarks,
      });

      const [eligibilityByCourseId, studentEnrollments] = await Promise.all([
        fetchEligibilityByStudent(selectedStudentId),
        fetchEnrollments({ studentId: selectedStudentId }),
      ]);

      const coursesById: Record<string, Course> = Object.fromEntries(
        courses.map((c) => [c.id, c])
      );

      const student = students.find((s) => String(s.id) === selectedStudentId);
      const result = evaluateEligibility({
        targetCourseId,
        prerequisites: prereqs,
        studentEnrollments,
        coursesById,
        completedCourseIds: student?.completed_course_ids,
        eligibilityByCourseId,
      });

      const targetCourse = coursesById[targetCourseId];
      const studentName = student?.full_name ?? "Student";
      setSubmitResult({
        id: `${selectedStudentId}:${targetCourseId}`,
        student: studentName,
        course: targetCourse ? `${targetCourse.code} - ${targetCourse.name}` : targetCourseId,
        eligible: result.isEligible,
        prerequisites: result.prerequisiteChecks.map((p) => ({
          name: p.prerequisiteName,
          completed: p.completed,
          grade: p.grade,
        })),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to submit marks";
      setSubmitError(message);
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <DashboardShell role="faculty" title="Eligibility" subtitle="Check student eligibility" userName={user?.full_name ?? "Faculty"}>
      <PageContainer>
        <SectionHeader title="Eligibility Checks" description="View prerequisite compliance for your students" />

        <AnimatedCard delay={0.05} hover={false}>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Student</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                >
                  <option value="">Select student</option>
                  {students.map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-neutral-500 mb-1">Completed course</label>
                <select
                  value={completedCourseId}
                  onChange={(e) => setCompletedCourseId(e.target.value)}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                >
                  <option value="">Select course</option>
                  {courses.map((c) => (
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
                    <p className="text-sm text-white font-semibold">{submitResult.student}</p>
                    <p className="text-xs text-neutral-500">{submitResult.course}</p>
                  </div>
                  <Badge variant={submitResult.eligible ? "success" : "error"}>
                    {submitResult.eligible ? "Eligible" : "Blocked"}
                  </Badge>
                </div>
                <div className="mt-3 space-y-2">
                  {submitResult.prerequisites.map((p, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs">
                      <span className={p.completed ? "text-emerald-400" : "text-red-400"}>
                        {p.completed ? "Met" : "Missing"}
                      </span>
                      <span className="text-neutral-300">{p.name}</span>
                      <span className="text-neutral-500">{p.grade ?? "—"}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </form>
        </AnimatedCard>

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
