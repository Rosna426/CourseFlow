"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import DataTable from "@/components/DataTable";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { fetchCourses, fetchEnrollments } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Enrollment } from "@/types";

type CourseRow = {
  id: string;
  code: string;
  name: string;
  department: string;
  credits: number;
  grade: string | null;
  status: Enrollment["status"];
};

const columns = [
  {
    key: "code",
    label: "Code",
    render: (item: Record<string, unknown>) => (
      <span className="font-bold text-violet-400">{String(item.code)}</span>
    ),
  },
  {
    key: "name",
    label: "Course Name",
    render: (item: Record<string, unknown>) => (
      <span className="font-medium text-white">{String(item.name)}</span>
    ),
  },
  { key: "department", label: "Department" },
  { key: "credits", label: "Credits" },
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
    render: (item: Record<string, unknown>) => (
      <Badge variant={item.status === "enrolled" ? "info" : item.status === "completed" ? "success" : item.status === "failed" ? "error" : "warning"}>
        {String(item.status)}
      </Badge>
    ),
  },
];

export default function StudentCoursesPage() {
  const { user } = useAuth();
  const [enrolledCourses, setEnrolledCourses] = useState<CourseRow[]>([]);
  const [completedCourses, setCompletedCourses] = useState<CourseRow[]>([]);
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

        const [enrollments, courses] = await Promise.all([
          fetchEnrollments({ studentId: user.id }),
          fetchCourses(),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const mapped: CourseRow[] = enrollments
          .map((e) => {
            const course = coursesById[e.course_id];
            if (!course) return null;
            return {
              id: e.id,
              code: course.code,
              name: course.name,
              department: course.department,
              credits: course.credits,
              grade: e.grade ?? null,
              status: e.status,
            };
          })
          .filter((x): x is CourseRow => Boolean(x));

        const completedFromStudent: CourseRow[] = (user.completed_course_ids ?? [])
          .map((courseId) => {
            const course = coursesById[String(courseId)];
            if (!course) return null;
            return {
              id: String(courseId),
              code: course.code,
              name: course.name,
              department: course.department,
              credits: course.credits,
              grade: null,
              status: "completed",
            };
          })
          .filter((x): x is CourseRow => Boolean(x));

        if (!mounted) return;
        setEnrolledCourses(mapped.filter((c) => c.status === "enrolled"));
        setCompletedCourses(completedFromStudent);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load courses";
        setError(message);
        setEnrolledCourses([]);
        setCompletedCourses([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const enrolledCredits = useMemo(
    () => enrolledCourses.reduce((s, c) => s + (c.credits ?? 0), 0),
    [enrolledCourses]
  );

  return (
    <DashboardShell role="student" title="My Courses" subtitle="View your enrolled and completed courses" userName={user?.full_name ?? "Student"}>
      <PageContainer>
        <SectionHeader title="Current Courses" description="Spring 2026 enrollment" />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Currently Enrolled", value: enrolledCourses.length, color: "text-violet-400" },
            { label: "Total Credits", value: enrolledCredits, color: "text-indigo-400" },
            { label: "Completed Courses", value: completedCourses.length, color: "text-emerald-400" },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
            >
              <p className="text-xs text-neutral-500">{stat.label}</p>
              <p className={`text-xl font-bold ${stat.color}`}>{stat.value}</p>
            </motion.div>
          ))}
        </div>

        <DataTable
          columns={columns}
          data={enrolledCourses as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading…" : error ? error : "No courses enrolled"}
        />

        <SectionHeader title="Completed Courses" description="Previously completed courses" />
        <DataTable
          columns={columns}
          data={completedCourses as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading…" : error ? error : "No completed courses"}
        />
      </PageContainer>
    </DashboardShell>
  );
}
