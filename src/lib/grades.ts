const gradePoints: Record<string, number> = {
  "A+": 4.0,
  A: 4.0,
  "A-": 3.7,
  "B+": 3.3,
  B: 3.0,
  "B-": 2.7,
  "C+": 2.3,
  C: 2.0,
  "C-": 1.7,
  "D+": 1.3,
  D: 1.0,
  "D-": 0.7,
  F: 0.0,
};

export function normalizeGrade(grade: string | null | undefined): string | null {
  if (!grade) return null;
  const g = grade.trim().toUpperCase();
  return g.length ? g : null;
}

export function gradeToPoints(grade: string | null | undefined): number | null {
  const g = normalizeGrade(grade);
  if (!g) return null;
  return gradePoints[g] ?? null;
}

export function meetsMinGrade(params: {
  earned: string | null | undefined;
  min: string | null | undefined;
}): boolean {
  // If the rule doesn't specify a min, any completed grade counts.
  if (!params.min) return normalizeGrade(params.earned) !== null;

  const earnedPts = gradeToPoints(params.earned);
  const minPts = gradeToPoints(params.min);

  if (earnedPts === null || minPts === null) return false;
  return earnedPts >= minPts;
}

export function pointsToGpa(points: number[]): number | null {
  if (points.length === 0) return null;
  const avg = points.reduce((s, p) => s + p, 0) / points.length;
  return Math.round(avg * 100) / 100;
}
