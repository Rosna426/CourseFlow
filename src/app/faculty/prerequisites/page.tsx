"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import DataTable from "@/components/DataTable";
import { PageContainer, SectionHeader, Badge, GradientButton } from "@/components/ui";
import { ArrowRight, Plus } from "lucide-react";
import { fetchCourses, fetchEnrollments, fetchPrerequisites } from "@/lib/db";
import { meetsMinGrade } from "@/lib/grades";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Enrollment, Prerequisite } from "@/types";

const columns = [
  {
    key: "course",
    label: "Course",
    render: (item: Record<string, unknown>) => (
      <span className="font-medium text-white">{String(item.course)}</span>
    ),
  },
  {
    key: "prerequisite",
    label: "Requires",
    render: (item: Record<string, unknown>) => (
      <div className="flex items-center gap-2">
        <ArrowRight size={14} className="text-violet-400" />
        <span>{String(item.prerequisite)}</span>
      </div>
    ),
  },
  {
    key: "mandatory",
    label: "Type",
    render: (item: Record<string, unknown>) => (
      <Badge variant={item.mandatory ? "error" : "info"}>
        {item.mandatory ? "Mandatory" : "Optional"}
      </Badge>
    ),
  },
  { key: "minGrade", label: "Min Grade" },
  {
    key: "compliance",
    label: "Compliance",
    render: (item: Record<string, unknown>) => {
      const met = Number(item.studentsMet);
      const total = Number(item.studentsTotal);
      const pct = Math.round((met / total) * 100);
      return (
        <div className="flex items-center gap-2">
          <div className="w-16 h-1.5 bg-neutral-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full"
              style={{ width: `${pct}%` }}
            />
          </div>
          <span className="text-xs text-neutral-400">{pct}%</span>
        </div>
      );
    },
  },
];

type PrereqComplianceRow = {
  id: string;
  course: string;
  prerequisite: string;
  mandatory: boolean;
  minGrade: string;
  studentsMet: number;
  studentsTotal: number;
};

export default function FacultyPrerequisitesPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<PrereqComplianceRow[]>([]);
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

        const visibleCourses = user?.department
          ? courses.filter((c) => c.department === user.department)
          : courses;
        const visibleCourseIds = new Set(visibleCourses.map((c) => c.id));

        const coursesById: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const semesterCounts = new Map<string, number>();
        for (const e of enrollments) {
          semesterCounts.set(e.semester, (semesterCounts.get(e.semester) ?? 0) + 1);
        }
        const currentSemester = Array.from(semesterCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";

        const enrolledByCourseId = new Map<string, Enrollment[]>();
        const completedByStudentId = new Map<string | number, Enrollment[]>();
        for (const e of enrollments) {
          if (currentSemester && e.semester !== currentSemester) continue;

          if (e.status === "enrolled") {
            const list = enrolledByCourseId.get(e.course_id) ?? [];
            list.push(e);
            enrolledByCourseId.set(e.course_id, list);
          }

          if (e.status === "completed") {
            const list = completedByStudentId.get(e.student_id) ?? [];
            list.push(e);
            completedByStudentId.set(e.student_id, list);
          }
        }

        const mapped: PrereqComplianceRow[] = (prereqs as Prerequisite[])
          .filter((p) => visibleCourseIds.has(p.course_id))
          .map((p) => {
            const course = coursesById[p.course_id];
            const prereqCourse = coursesById[p.prerequisite_course_id];
            const students = enrolledByCourseId.get(p.course_id) ?? [];
            const studentsTotal = students.length;

            let studentsMet = 0;
            for (const enrollment of students) {
              const completed = completedByStudentId.get(enrollment.student_id) ?? [];
              const completedPrereq = completed.find((c) => c.course_id === p.prerequisite_course_id);
              const met = completedPrereq
                ? meetsMinGrade({ earned: completedPrereq.grade ?? null, min: p.min_grade ?? null })
                : false;
              if (met) studentsMet += 1;
            }

            return {
              id: p.id,
              course: course ? `${course.code} - ${course.name}` : p.course_id,
              prerequisite: prereqCourse
                ? `${prereqCourse.code} - ${prereqCourse.name}`
                : p.prerequisite_course_id,
              mandatory: Boolean(p.is_mandatory),
              minGrade: p.min_grade ?? "—",
              studentsMet,
              studentsTotal,
            };
          });

        if (!mounted) return;
        setRows(mapped);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load prerequisites";
        setError(message);
        setRows([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [user?.department]);

  return (
    <DashboardShell role="faculty" title="Prerequisites" subtitle="Course prerequisite management" userName={user?.full_name ?? "Faculty"}>
      <PageContainer>
        <SectionHeader
          title="Course Prerequisites"
          description="Manage prerequisites for your courses"
          action={
            <GradientButton>
              <span className="flex items-center gap-2">
                <Plus size={16} />
                Request New Rule
              </span>
            </GradientButton>
          }
        />

        <DataTable
          columns={columns}
          data={rows as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading prerequisites…" : error ? error : "No prerequisites defined for your courses"}
        />
      </PageContainer>
    </DashboardShell>
  );
}
