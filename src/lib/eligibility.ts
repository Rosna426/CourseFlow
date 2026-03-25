import type { Course, Enrollment, Prerequisite, User } from "@/types";
import { meetsMinGrade, normalizeGrade } from "@/lib/grades";

export type EnrollmentWithJoins = Enrollment & {
  course?: Course;
  student?: User;
};

export type PrerequisiteWithCourses = Prerequisite & {
  course?: Course;
  prerequisite_course?: Course;
};

export interface PrerequisiteCheck {
  prerequisiteCourseId: string;
  prerequisiteName: string;
  completed: boolean;
  grade: string | null;
  minGrade: string | null;
  mandatory: boolean;
}

export interface EligibilityResult {
  isEligible: boolean;
  missingPrerequisites: string[];
  completedPrerequisites: string[];
  prerequisiteChecks: PrerequisiteCheck[];
}

function courseLabel(course?: Course): string {
  if (!course) return "Unknown course";
  return `${course.code} - ${course.name}`;
}

export function evaluateEligibility(params: {
  targetCourseId: string;
  prerequisites: PrerequisiteWithCourses[];
  studentEnrollments: Enrollment[];
  coursesById: Record<string, Course | undefined>;
  completedCourseIds?: Array<string | number>;
  eligibilityByCourseId?: Record<string, { grade: string | null; status: string | null }>;
}): EligibilityResult {
  const prereqsForCourse = params.prerequisites.filter((p) => p.course_id === params.targetCourseId);

  const completedByCourseId = new Map<string, Enrollment>();
  for (const enr of params.studentEnrollments) {
    // treat "completed" with any non-null grade as completion
    if (enr.status === "completed" && normalizeGrade(enr.grade) !== null) {
      completedByCourseId.set(enr.course_id, enr);
    }
  }

  const completedCourseIdSet = new Set(
    (params.completedCourseIds ?? []).map((id) => String(id))
  );

  const checks: PrerequisiteCheck[] = prereqsForCourse.map((p) => {
    const completedEnrollment = completedByCourseId.get(p.prerequisite_course_id);
    const eligibilityRow = params.eligibilityByCourseId?.[p.prerequisite_course_id];
    const eligibilityStatus = eligibilityRow?.status?.toLowerCase();
    const earnedGrade = completedEnrollment?.grade ?? eligibilityRow?.grade ?? null;
    const hasEligibilityStatus = Boolean(eligibilityStatus);

    const completed = hasEligibilityStatus
      ? eligibilityStatus === "completed" || eligibilityStatus === "passed" || eligibilityStatus === "eligible"
        ? meetsMinGrade({ earned: earnedGrade, min: p.min_grade ?? null })
        : false
      : completedEnrollment
        ? meetsMinGrade({ earned: earnedGrade, min: p.min_grade ?? null })
        : completedCourseIdSet.has(p.prerequisite_course_id) && !p.min_grade;

    const prerequisiteCourse = params.coursesById[p.prerequisite_course_id];

    return {
      prerequisiteCourseId: p.prerequisite_course_id,
      prerequisiteName: courseLabel(prerequisiteCourse),
      completed,
      grade: normalizeGrade(earnedGrade),
      minGrade: p.min_grade ?? null,
      mandatory: Boolean(p.is_mandatory),
    };
  });

  const missingMandatory = checks.filter((c) => c.mandatory && !c.completed);
  const completedOnes = checks.filter((c) => c.completed);

  return {
    isEligible: missingMandatory.length === 0,
    missingPrerequisites: missingMandatory.map((c) => c.prerequisiteName),
    completedPrerequisites: completedOnes.map((c) => c.prerequisiteName),
    prerequisiteChecks: checks,
  };
}
