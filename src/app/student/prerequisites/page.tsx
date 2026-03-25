"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { ArrowRight, CheckCircle, XCircle } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchEligibilityByStudent, fetchEnrollments, fetchPrerequisites } from "@/lib/db";
import { evaluateEligibility } from "@/lib/eligibility";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Prerequisite } from "@/types";

type ChainRow = {
  id: string;
  target: string;
  prerequisites: { course: string; completed: boolean; grade: string | null }[];
  unlocked: boolean;
};

export default function StudentPrerequisitesPage() {
  const { user } = useAuth();
  const [prerequisiteChains, setPrerequisiteChains] = useState<ChainRow[]>([]);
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

        const courseIdsWithPrereqs = new Set(
          (prereqs as Prerequisite[]).map((p) => p.course_id)
        );

        const mapped: ChainRow[] = courses
          .filter((c) => courseIdsWithPrereqs.has(c.id))
          .map((c) => {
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
              target: `${c.code} - ${c.name}`,
              prerequisites: res.prerequisiteChecks.map((p) => ({
                course: p.prerequisiteName,
                completed: p.completed,
                grade: p.grade,
              })),
              unlocked: res.isEligible,
            };
          })
          .sort((a, b) => Number(b.unlocked) - Number(a.unlocked))
          .slice(0, 8);

        if (!mounted) return;
        setPrerequisiteChains(mapped);
      } catch (err: unknown) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : "Failed to load prerequisites";
        setError(message);
        setPrerequisiteChains([]);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  const unlockedCount = useMemo(
    () => prerequisiteChains.filter((p) => p.unlocked).length,
    [prerequisiteChains]
  );

  return (
    <DashboardShell role="student" title="Prerequisites" subtitle="Track your prerequisite completion" userName={user?.full_name ?? "Student"}>
      <PageContainer>
        <SectionHeader title="My Prerequisites" description="Prerequisites needed for advanced courses" />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
          >
            <p className="text-xs text-neutral-500">Total Chains</p>
            <p className="text-xl font-bold text-white">{prerequisiteChains.length}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
          >
            <p className="text-xs text-neutral-500">Unlocked</p>
            <p className="text-xl font-bold text-emerald-400">{unlockedCount}</p>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="px-4 py-3 rounded-lg bg-neutral-900 border border-neutral-800"
          >
            <p className="text-xs text-neutral-500">Pending</p>
            <p className="text-xl font-bold text-amber-400">{prerequisiteChains.length - unlockedCount}</p>
          </motion.div>
        </div>

        <div className="space-y-4">
          {prerequisiteChains.map((chain, i) => (
            <AnimatedCard key={chain.id} delay={0.1 + i * 0.1} hover={false}>
              <div className="flex items-start justify-between mb-4">
                <div>
                  <p className="text-sm font-semibold text-white">{chain.target}</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    {chain.prerequisites.filter((p) => p.completed).length}/{chain.prerequisites.length} prerequisites completed
                  </p>
                </div>
                <Badge variant={chain.unlocked ? "success" : "warning"}>
                  {chain.unlocked ? "Unlocked" : "Locked"}
                </Badge>
              </div>

              {/* Chain visualization */}
              <div className="flex items-center gap-2 flex-wrap">
                {chain.prerequisites.map((prereq, j) => (
                  <div key={j} className="flex items-center gap-2">
                    <motion.div
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.3 + j * 0.1 }}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
                        prereq.completed
                          ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-400"
                          : "bg-neutral-800 border border-neutral-700 text-neutral-400"
                      }`}
                    >
                      {prereq.completed ? (
                        <CheckCircle size={14} />
                      ) : (
                        <XCircle size={14} />
                      )}
                      <span className="text-xs font-medium">{prereq.course.split(" - ")[0]}</span>
                      {prereq.grade && (
                        <span className="text-xs opacity-70">({prereq.grade})</span>
                      )}
                    </motion.div>
                    <ArrowRight size={14} className="text-neutral-600" />
                  </div>
                ))}
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3 + chain.prerequisites.length * 0.1 }}
                  className={`px-3 py-2 rounded-lg text-sm font-medium ${
                    chain.unlocked
                      ? "bg-violet-500/10 border border-violet-500/30 text-violet-400"
                      : "bg-neutral-800/50 border border-neutral-700/50 text-neutral-500"
                  }`}
                >
                  {chain.target.split(" - ")[0]}
                </motion.div>
              </div>
            </AnimatedCard>
          ))}
          {prerequisiteChains.length === 0 && (
            <p className="text-sm text-neutral-500">
              {loading ? "Loading…" : error ? error : "No prerequisite chains found"}
            </p>
          )}
        </div>
      </PageContainer>
    </DashboardShell>
  );
}
