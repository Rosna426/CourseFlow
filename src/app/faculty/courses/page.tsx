"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import DataTable from "@/components/DataTable";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { fetchCourses, fetchEnrollments } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";

type CourseRow = {
  id: string;
  code: string;
  name: string;
  semester: string;
  enrolled: number;
  capacity: number | null;
  status: "active" | "inactive";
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
  { key: "semester", label: "Semester" },
  {
    key: "enrolled",
    label: "Enrollment",
    render: (item: Record<string, unknown>) => (
      <span>{String(item.enrolled)}{item.capacity ? `/${String(item.capacity)}` : ""}</span>
    ),
  },
  {
    key: "status",
    label: "Status",
    render: (item: Record<string, unknown>) => (
      <Badge variant={item.status === "active" ? "success" : "info"}>
        {String(item.status)}
      </Badge>
    ),
  },
];

export default function FacultyCoursesPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState<CourseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [courses, enrollments] = await Promise.all([
          fetchCourses(),
          fetchEnrollments(),
        ]);

        const visibleCourses = user?.department
          ? courses.filter((c) => c.department === user.department)
          : courses;

        // Pick a "current" semester heuristically as the most common semester.
        const semesterCounts = new Map<string, number>();
        for (const e of enrollments) {
          semesterCounts.set(e.semester, (semesterCounts.get(e.semester) ?? 0) + 1);
        }
        const currentSemester = Array.from(semesterCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";

        const enrolledCountsByCourseId = new Map<string, number>();
        for (const e of enrollments) {
          if (currentSemester && e.semester !== currentSemester) continue;
          if (e.status !== "enrolled") continue;
          enrolledCountsByCourseId.set(e.course_id, (enrolledCountsByCourseId.get(e.course_id) ?? 0) + 1);
        }

        const mapped: CourseRow[] = visibleCourses.map((c) => {
          const enrolled = enrolledCountsByCourseId.get(c.id) ?? 0;
          return {
            id: c.id,
            code: c.code,
            name: c.name,
            semester: currentSemester || "—",
            enrolled,
            capacity: null,
            status: enrolled > 0 ? "active" : "inactive",
          };
        });

        if (!mounted) return;
        setRows(mapped);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load courses";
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

  const activeCourses = useMemo(() => rows.filter((r) => r.status === "active"), [rows]);
  const totalStudents = useMemo(
    () => activeCourses.reduce((s, c) => s + c.enrolled, 0),
    [activeCourses]
  );

  return (
    <DashboardShell role="faculty" title="My Courses" subtitle="Courses you teach" userName={user?.full_name ?? "Faculty"}>
      <PageContainer>
        <SectionHeader
          title="My Courses"
          description="View and manage courses assigned to you"
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Active Courses", value: activeCourses.length, color: "text-emerald-400" },
            { label: "Enrolled Students", value: totalStudents, color: "text-violet-400" },
            { label: "Department", value: user?.department ?? "All", color: "text-indigo-400" },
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
          data={rows as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading courses…" : error ? error : "No courses assigned"}
        />
      </PageContainer>
    </DashboardShell>
  );
}
