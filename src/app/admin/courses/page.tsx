"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import DataTable from "@/components/DataTable";
import { PageContainer, SectionHeader, GradientButton } from "@/components/ui";
import AnimatedCard from "@/components/AnimatedCard";
import { Plus, Search, Filter } from "lucide-react";
import { motion } from "framer-motion";
import { createCourse, fetchCourses } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import type { Course } from "@/types";

const columns = [
  { key: "code", label: "Code" },
  { key: "name", label: "Course Name" },
  { key: "department", label: "Department" },
  {
    key: "credits",
    label: "Credits",
    render: (item: Record<string, unknown>) => (
      <span className="font-semibold text-white">{String(item.credits)}</span>
    ),
  },
  {
    key: "created_at",
    label: "Created",
    render: (item: Record<string, unknown>) => (
      <span className="text-neutral-400">
        {typeof item.created_at === "string"
          ? new Date(item.created_at).toLocaleDateString()
          : "—"}
      </span>
    ),
  },
];

export default function AdminCoursesPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formValues, setFormValues] = useState({
    name: "",
    semester: "",
    departmentId: "",
    credits: "",
    facultyId: "",
  });

  const { user } = useAuth();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await fetchCourses();
        if (!mounted) return;
        setCourses(data);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load courses";
        setError(message);
        setCourses([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return courses;
    return courses.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [courses, searchQuery]);

  const totalCredits = useMemo(
    () => courses.reduce((s, c) => s + (typeof c.credits === "number" ? c.credits : 0), 0),
    [courses]
  );

  const resetForm = () => {
    setFormValues({ name: "", semester: "", departmentId: "", credits: "", facultyId: "" });
    setFormError(null);
  };

  const handleSubmit = async () => {
    if (!formValues.name.trim() || !formValues.semester.trim() || !formValues.departmentId.trim()) {
      setFormError("Name, semester, and department are required.");
      return;
    }

    const departmentId = Number(formValues.departmentId);
    if (Number.isNaN(departmentId)) {
      setFormError("Department ID must be a number.");
      return;
    }

    const credits = formValues.credits.trim() ? Number(formValues.credits) : undefined;
    if (formValues.credits.trim() && Number.isNaN(credits)) {
      setFormError("Credits must be a number.");
      return;
    }

    const facultyId = formValues.facultyId.trim() ? Number(formValues.facultyId) : undefined;
    if (formValues.facultyId.trim() && Number.isNaN(facultyId)) {
      setFormError("Faculty ID must be a number.");
      return;
    }

    try {
      setSubmitting(true);
      setFormError(null);
      await createCourse({
        name: formValues.name.trim(),
        semester: formValues.semester.trim(),
        departmentId,
        credits,
        facultyId: facultyId ?? null,
      });
      const data = await fetchCourses();
      setCourses(data);
      setShowForm(false);
      resetForm();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to create course";
      setFormError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardShell role="admin" title="Courses" subtitle="Manage all courses in the system" userName={user?.full_name ?? "Admin"}>
      <PageContainer>
        <SectionHeader
          title="Course Management"
          description="Add, edit, and manage courses across all departments"
          action={
            <GradientButton onClick={() => setShowForm((v) => !v)}>
              <span className="flex items-center gap-2">
                <Plus size={16} />
                {showForm ? "Close" : "Add Course"}
              </span>
            </GradientButton>
          }
        />

        {showForm && (
          <AnimatedCard delay={0.05} hover={false}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Course Name</label>
                <input
                  value={formValues.name}
                  onChange={(e) => setFormValues((v) => ({ ...v, name: e.target.value }))}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                  placeholder="Introduction to Databases"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Semester</label>
                <input
                  value={formValues.semester}
                  onChange={(e) => setFormValues((v) => ({ ...v, semester: e.target.value }))}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                  placeholder="Spring 2026"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Department ID</label>
                <input
                  value={formValues.departmentId}
                  onChange={(e) => setFormValues((v) => ({ ...v, departmentId: e.target.value }))}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                  placeholder="1"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Credits</label>
                <input
                  value={formValues.credits}
                  onChange={(e) => setFormValues((v) => ({ ...v, credits: e.target.value }))}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                  placeholder="3"
                />
              </div>
              <div>
                <label className="block text-xs text-neutral-400 mb-1">Faculty ID (optional)</label>
                <input
                  value={formValues.facultyId}
                  onChange={(e) => setFormValues((v) => ({ ...v, facultyId: e.target.value }))}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white"
                  placeholder="12"
                />
              </div>
            </div>

            {formError && <p className="text-sm text-red-400 mt-3">{formError}</p>}

            <div className="mt-4 flex items-center gap-3">
              <GradientButton onClick={handleSubmit} disabled={submitting}>
                {submitting ? "Creating..." : "Create Course"}
              </GradientButton>
              <button
                className="text-sm text-neutral-400 hover:text-neutral-200"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
              >
                Cancel
              </button>
            </div>
          </AnimatedCard>
        )}

        {/* Filters */}
        <AnimatedCard delay={0.1} hover={false}>
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search courses by name or code..."
                className="w-full pl-9 pr-4 py-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white placeholder-neutral-500 focus:outline-none focus:border-violet-500/50 transition-colors"
              />
            </div>
            <button className="flex items-center gap-2 px-4 py-2.5 bg-neutral-800 border border-neutral-700 rounded-lg text-sm text-neutral-300 hover:bg-neutral-700 transition-colors">
              <Filter size={16} />
              Filters
            </button>
          </div>
        </AnimatedCard>

        {/* Stats summary */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: "Total Courses", value: courses.length, color: "text-violet-400" },
            { label: "Total Credits", value: totalCredits, color: "text-emerald-400" },
            { label: "Departments", value: new Set(courses.map(c => c.department)).size, color: "text-indigo-400" },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + i * 0.1 }}
              className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
            >
              <p className="text-xs text-neutral-500">{stat.label}</p>
              <p className={`text-xl font-bold ${stat.color}`}>{stat.value}</p>
            </motion.div>
          ))}
        </div>

        <DataTable
          columns={columns}
          data={filteredCourses as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading courses…" : error ? error : "No courses found matching your search"}
        />

        {error && !loading && (
          <p className="text-sm text-red-400 mt-4">{error}</p>
        )}
      </PageContainer>
    </DashboardShell>
  );
}
