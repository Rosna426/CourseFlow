"use client";

import { useEffect, useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, Badge } from "@/components/ui";
import { TrendingUp } from "lucide-react";
import { motion } from "framer-motion";
import { fetchCourses, fetchEnrollments } from "@/lib/db";
import { gradeToPoints, pointsToGpa } from "@/lib/grades";
import { useAuth } from "@/hooks/useAuth";
import type { Course, Enrollment } from "@/types";

type SemesterRow = { semester: string; courses: number; credits: number; gpa: number; status: "current" | "completed" };
type AchievementRow = { label: string; semester: string; icon: string };
type SkillRow = { skill: string; level: number; color: string };

export default function StudentProgressPage() {
  const { user } = useAuth();
  const [semesterHistory, setSemesterHistory] = useState<SemesterRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementRow[]>([]);
  const [skillProgress, setSkillProgress] = useState<SkillRow[]>([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      if (!user?.id) return;

      try {
        const [courses, enrollments] = await Promise.all([
          fetchCourses(),
          fetchEnrollments({ studentId: user.id }),
        ]);

        const coursesById: Record<string, Course> = Object.fromEntries(
          courses.map((c) => [c.id, c])
        );

        const bySemester = new Map<string, Enrollment[]>();
        for (const e of enrollments) {
          const list = bySemester.get(e.semester) ?? [];
          list.push(e);
          bySemester.set(e.semester, list);
        }

        // Determine current semester heuristically (most enrollments with status=enrolled).
        const currentSemester = Array.from(bySemester.entries())
          .map(([sem, list]) => [sem, list.filter((e) => e.status === "enrolled").length] as const)
          .sort((a, b) => b[1] - a[1])[0]?.[0];

        const semesters: SemesterRow[] = Array.from(bySemester.entries())
          .map(([semester, list]) => {
            const credits = list.reduce((s, e) => s + (coursesById[e.course_id]?.credits ?? 0), 0);
            const points = list
              .filter((e) => e.status === "completed")
              .map((e) => gradeToPoints(e.grade))
              .filter((p): p is number => typeof p === "number");
            const gpa = pointsToGpa(points) ?? 0;
            return {
              semester,
              courses: list.length,
              credits,
              gpa,
              status: (semester === currentSemester ? "current" : "completed") as SemesterRow["status"],
            };
          })
          .sort((a, b) => b.semester.localeCompare(a.semester));

        const completedEnrollments = enrollments.filter((e) => e.status === "completed");
        const overallPoints = completedEnrollments
          .map((e) => gradeToPoints(e.grade))
          .filter((p): p is number => typeof p === "number");
        const overallGpa = pointsToGpa(overallPoints);

        const ach: AchievementRow[] = [];
        const deanSem = semesters.find((s) => s.status === "completed" && s.gpa >= 3.5);
        if (deanSem) ach.push({ label: "Dean's List", semester: deanSem.semester, icon: "🏆" });
        if (completedEnrollments.length >= 10) ach.push({ label: "10+ Courses Completed", semester: semesters[0]?.semester ?? "—", icon: "🎯" });
        if (overallGpa !== null && overallGpa >= 3.5) ach.push({ label: "High GPA", semester: semesters[0]?.semester ?? "—", icon: "⭐" });
        if (ach.length === 0) ach.push({ label: "Getting Started", semester: semesters[0]?.semester ?? "—", icon: "🚀" });

        // Department credit distribution as "skills".
        const creditsByDept = new Map<string, number>();
        for (const e of completedEnrollments) {
          const c = coursesById[e.course_id];
          if (!c) continue;
          creditsByDept.set(c.department, (creditsByDept.get(c.department) ?? 0) + c.credits);
        }
        const totalCredits = Array.from(creditsByDept.values()).reduce((s, n) => s + n, 0) || 1;
        const colors = [
          "from-violet-500 to-indigo-500",
          "from-indigo-500 to-cyan-500",
          "from-emerald-500 to-teal-500",
          "from-amber-500 to-orange-500",
        ];
        const skills: SkillRow[] = Array.from(creditsByDept.entries())
          .map(([dept, credits]) => ({
            skill: dept,
            level: Math.round((credits / totalCredits) * 100),
          }))
          .sort((a, b) => b.level - a.level)
          .slice(0, 4)
          .map((s, i) => ({ ...s, color: colors[i] }));

        if (!mounted) return;
        setSemesterHistory(semesters.slice(0, 6));
        setAchievements(ach.slice(0, 3));
        setSkillProgress(skills);
      } catch {
        if (!mounted) return;
        setSemesterHistory([]);
        setAchievements([]);
        setSkillProgress([]);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  return (
    <DashboardShell role="student" title="Progress" subtitle="Track your academic journey" userName={user?.full_name ?? "Student"}>
      <PageContainer>
        <SectionHeader title="Academic Progress" description="Your performance over time" />

        {/* GPA Chart (simplified) */}
        <AnimatedCard delay={0.1} hover={false}>
          <div className="flex items-center gap-3 mb-4">
            <TrendingUp size={20} className="text-violet-400" />
            <h3 className="text-sm font-semibold text-white">GPA History</h3>
          </div>
          <div className="flex items-end gap-4 h-40">
            {semesterHistory.map((sem, i) => {
              const heightPct = (sem.gpa / 4.0) * 100;
              return (
                <div key={sem.semester} className="flex-1 flex flex-col items-center gap-2">
                  <span className="text-xs font-bold text-white">{sem.gpa}</span>
                  <motion.div
                    initial={{ height: 0 }}
                    animate={{ height: `${heightPct}%` }}
                    transition={{ duration: 0.8, delay: 0.3 + i * 0.15 }}
                    className={`w-full rounded-t-lg ${
                      sem.status === "current"
                        ? "bg-gradient-to-t from-violet-600 to-indigo-500"
                        : "bg-gradient-to-t from-neutral-700 to-neutral-600"
                    }`}
                  />
                  <span className="text-xs text-neutral-500 text-center">{sem.semester.split(" ")[0]}<br />{sem.semester.split(" ")[1]}</span>
                </div>
              );
            })}
            {semesterHistory.length === 0 && (
              <p className="text-sm text-neutral-500">No semester history yet</p>
            )}
          </div>
        </AnimatedCard>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Semester History */}
          <AnimatedCard delay={0.3} hover={false}>
            <SectionHeader title="Semester History" />
            <div className="mt-4 space-y-3">
              {semesterHistory.map((sem, i) => (
                <motion.div
                  key={sem.semester}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4 + i * 0.1 }}
                  className="flex items-center justify-between p-3 rounded-lg hover:bg-neutral-800/50 transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium text-white">{sem.semester}</p>
                    <p className="text-xs text-neutral-500">{sem.courses} courses • {sem.credits} credits</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-white">{sem.gpa}</p>
                    <Badge variant={sem.status === "current" ? "info" : "success"}>
                      {sem.status}
                    </Badge>
                  </div>
                </motion.div>
              ))}
            </div>
          </AnimatedCard>

          {/* Achievements */}
          <AnimatedCard delay={0.4} hover={false}>
            <SectionHeader title="Achievements" />
            <div className="mt-4 space-y-3">
              {achievements.map((a, i) => (
                <motion.div
                  key={a.label}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.5 + i * 0.1 }}
                  className="flex items-center gap-3 p-3 rounded-lg bg-neutral-800/30"
                >
                  <span className="text-2xl">{a.icon}</span>
                  <div>
                    <p className="text-sm font-medium text-white">{a.label}</p>
                    <p className="text-xs text-neutral-500">{a.semester}</p>
                  </div>
                </motion.div>
              ))}
            </div>

            {/* Skill Progress */}
            <div className="mt-6">
              <p className="text-xs font-medium text-neutral-400 uppercase tracking-wider mb-3">Skill Mastery</p>
              <div className="space-y-3">
                {skillProgress.map((skill, i) => (
                  <div key={skill.skill}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm text-neutral-300">{skill.skill}</span>
                      <span className="text-xs text-neutral-500">{skill.level}%</span>
                    </div>
                    <div className="w-full h-2 bg-neutral-700 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${skill.level}%` }}
                        transition={{ duration: 0.8, delay: 0.6 + i * 0.1 }}
                        className={`h-full bg-gradient-to-r ${skill.color} rounded-full`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </AnimatedCard>
        </div>
      </PageContainer>
    </DashboardShell>
  );
}
