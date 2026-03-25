"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import DataTable from "@/components/DataTable";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import AnimatedCard from "@/components/AnimatedCard";
import { Search } from "lucide-react";
import { fetchCourses, fetchEnrollments, fetchPrerequisites, fetchStudents } from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Enrollment, Prerequisite, User } from "@/types";

type StudentRow = {
  id: string;
  name: string;
  email: string;
  course: string;
  grade: string | null;
  status: Enrollment["status"];
  eligible: boolean;
};

const columns = [
  {
    key: "name",
    label: "Student",
    render: (item: Record<string, unknown>) => (
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-xs font-bold text-white">
          {String(item.name).charAt(0)}
        </div>
        <div>
          <p className="font-medium text-white">{String(item.name)}</p>
          <p className="text-xs text-neutral-500">{String(item.email)}</p>
        </div>
      </div>
    ),
  },
  { key: "course", label: "Course" },
  {
    key: "grade",
    label: "Grade",
    render: (item: Record<string, unknown>) => (
      <span className={item.grade ? "font-semibold text-white" : "text-neutral-500"}>
        {item.grade ? String(item.grade) : "—"}
      </span>
    ),
  },
  {
    key: "status",
    label: "Status",
    render: (item: Record<string, unknown>) => {
      const status = String(item.status);
      const variant =
        status === "enrolled"
          ? "success"
          : status === "completed"
          ? "info"
          : status === "failed"
          ? "error"
          : "warning";
      return <Badge variant={variant}>{status}</Badge>;
    },
  },
  {
    key: "eligible",
    label: "Eligible",
    render: (item: Record<string, unknown>) => (
      <Badge variant={item.eligible ? "success" : "error"}>
        {item.eligible ? "Yes" : "No"}
      </Badge>
    ),
  },
];

export default function FacultyStudentsPage() {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { user } = useAuth();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [enrollments, allCourses, prereqs] = await Promise.all([
          fetchEnrollments(),
          fetchCourses(),
          fetchPrerequisites(),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          allCourses.map((c) => [c.id, c])
        );

        const studentIds = Array.from(new Set(enrollments.map((e) => e.student_id)));
        const students = await fetchStudents({ ids: studentIds });
        const studentsById: Record<string, User> = Object.fromEntries(
          students.map((s) => [String(s.id), s])
        );

        const byStudent: Record<string, Enrollment[]> = {};
        for (const enr of enrollments) {
          byStudent[enr.student_id] = byStudent[enr.student_id] ?? [];
          byStudent[enr.student_id].push(enr);
        }

        const mapped: StudentRow[] = enrollments
          .map((enr) => {
            const student = studentsById[String(enr.student_id)];
            const course = coursesById[enr.course_id];

            if (!student || student.role !== "student" || !course) return null;

            const eligibility = evaluateEligibility({
              targetCourseId: enr.course_id,
              prerequisites: prereqs as unknown as Prerequisite[],
              studentEnrollments: byStudent[enr.student_id] ?? [],
              coursesById,
              completedCourseIds: student.completed_course_ids,
            });

            return {
              id: enr.id,
              name: student.full_name,
              email: student.email,
              course: course.code,
              grade: enr.grade ?? null,
              status: enr.status,
              eligible: eligibility.isEligible,
            };
          })
          .filter((x): x is StudentRow => Boolean(x));

        if (!mounted) return;
        setRows(mapped);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load students";
        setError(message);
        setRows([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
    );
  }, [rows, search]);

  return (
    <DashboardShell role="faculty" title="Students" subtitle="View students in your courses" userName={user?.full_name ?? "Faculty"}>
      <PageContainer>
        <SectionHeader title="My Students" description="Students currently enrolled in your courses" />

        <AnimatedCard delay={0.1} hover={false}>
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search students..."
              className="w-full pl-9 pr-4 py-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-violet-500/50 transition-colors"
            />
          </div>
        </AnimatedCard>

        <DataTable
          columns={columns}
          data={filtered as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading students…" : error ? error : "No students found"}
        />
      </PageContainer>
    </DashboardShell>
  );
}
