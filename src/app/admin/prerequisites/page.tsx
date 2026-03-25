"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import DataTable from "@/components/DataTable";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, GradientButton, Badge } from "@/components/ui";
import { Plus, GitBranch, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchPrerequisites } from "@/lib/db";
import { useAuth } from "@/hooks/useAuth";
import type { Course } from "@/types";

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
        {item.mandatory ? "Mandatory" : "Recommended"}
      </Badge>
    ),
  },
  {
    key: "minGrade",
    label: "Min Grade",
    render: (item: Record<string, unknown>) => (
      <span className="font-semibold text-white">{String(item.minGrade)}</span>
    ),
  },
];

type PrereqRow = {
  id: string;
  course: string;
  prerequisite: string;
  mandatory: boolean;
  minGrade: string;
  courseCode?: string;
  prerequisiteCode?: string;
};

export default function AdminPrerequisitesPage() {
  const [rows, setRows] = useState<PrereqRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { user } = useAuth();

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);

        const [courses, prereqs] = await Promise.all([
          fetchCourses(),
          fetchPrerequisites(),
        ]);

        const byId: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const mapped: PrereqRow[] = prereqs.map((p) => {
          const course = byId[p.course_id];
          const prereqCourse = byId[p.prerequisite_course_id];

          const courseLabel = course ? `${course.code} - ${course.name}` : p.course_id;
          const prereqLabel = prereqCourse ? `${prereqCourse.code} - ${prereqCourse.name}` : p.prerequisite_course_id;

          return {
            id: p.id,
            course: courseLabel,
            prerequisite: prereqLabel,
            mandatory: Boolean(p.is_mandatory),
            minGrade: p.min_grade ?? "—",
            courseCode: course?.code,
            prerequisiteCode: prereqCourse?.code,
          };
        });

        if (!mounted) return;
        setRows(mapped);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load prerequisite rules";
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

  const previewCodes = useMemo(() => {
    const codes = rows
      .flatMap((r) => [r.prerequisiteCode, r.courseCode])
      .filter((c): c is string => Boolean(c));
    return Array.from(new Set(codes)).slice(0, 4);
  }, [rows]);

  return (
    <DashboardShell role="admin" title="Prerequisites" subtitle="Manage course dependency rules" userName={user?.full_name ?? "Admin"}>
      <PageContainer>
        <SectionHeader
          title="Prerequisite Rules"
          description="Define and manage course dependency chains"
          action={
            <GradientButton>
              <span className="flex items-center gap-2">
                <Plus size={16} />
                Add Rule
              </span>
            </GradientButton>
          }
        />

        {/* Dependency visualization preview */}
        <AnimatedCard delay={0.1} hover={false}>
          <div className="flex items-center gap-3 mb-4">
            <GitBranch size={20} className="text-violet-400" />
            <h3 className="text-sm font-semibold text-white">Dependency Chain Preview</h3>
          </div>
          <div className="flex items-center gap-3 overflow-x-auto pb-2">
            {(previewCodes.length > 0 ? previewCodes : ["—"]).map((code, i) => (
              <div key={code} className="flex items-center gap-3">
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3 + i * 0.15 }}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-violet-600/20 to-indigo-600/20 border border-violet-500/30 text-sm font-medium text-white whitespace-nowrap"
                >
                  {code}
                </motion.div>
                {i < (previewCodes.length > 0 ? previewCodes.length - 1 : 0) && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.4 + i * 0.15 }}
                  >
                    <ArrowRight size={16} className="text-neutral-600" />
                  </motion.div>
                )}
              </div>
            ))}
          </div>
        </AnimatedCard>

        <DataTable
          columns={columns}
          data={rows as unknown as Record<string, unknown>[]}
          keyField="id"
          emptyMessage={loading ? "Loading prerequisite rules…" : error ? error : "No prerequisite rules defined"}
        />
      </PageContainer>
    </DashboardShell>
  );
}
