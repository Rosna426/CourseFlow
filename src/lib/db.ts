import { supabase } from "@/lib/supabase";
import type { Course, Enrollment, Prerequisite, User } from "@/types";

function uniq<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}

function chunk<T>(items: T[], size: number): T[][] {
  if (size <= 0) return [items];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

async function fetchDepartmentsMap(): Promise<Map<number, string>> {
  const { data, error } = await supabase.from("department").select("*");
  if (error) throw error;
  const m = new Map<number, string>();
  for (const row of data ?? []) {
    m.set(row.department_id, row.department_name);
  }
  return m;
}

function asStringId(value: unknown): string {
  return typeof value === "string" ? value : String(value);
}

type EligibilityRow = {
  eligibility_id: number;
  student_id: number;
  course_id: number;
  marks_obtained: number | null;
  grade: string | null;
  status: string | null;
};

export type EligibilityByCourseId = Record<string, { grade: string | null; status: string | null }>;

function mapEligibilityStatus(status: string | null | undefined, grade: string | undefined): Enrollment["status"] {
  const normalized = status?.toLowerCase();
  if (normalized === "completed" || normalized === "passed") return "completed";
  if (normalized === "failed") return "failed";
  if (normalized === "dropped") return "dropped";
  if (normalized === "enrolled") return "enrolled";
  return grade ? "completed" : "enrolled";
}

async function fetchEligibilityMap(params?: {
  studentId?: string | number;
  courseIds?: string[];
}): Promise<Map<string, EligibilityRow>> {
  let query = supabase.from("eligibility").select("*").order("eligibility_id", { ascending: false });

  if (params?.studentId) {
    query = query.eq("student_id", Number(params.studentId));
  }

  if (params?.courseIds && params.courseIds.length > 0) {
    query = query.in("course_id", params.courseIds.map((x) => Number(x)));
  }

  const { data, error } = await query;
  if (error) throw error;

  const map = new Map<string, EligibilityRow>();
  for (const row of (data ?? []) as EligibilityRow[]) {
    const key = `${row.student_id}:${row.course_id}`;
    if (!map.has(key)) {
      map.set(key, row);
    }
  }
  return map;
}

export async function fetchEligibilityByStudent(studentId: string | number): Promise<EligibilityByCourseId> {
  const map = await fetchEligibilityMap({ studentId });
  const result: EligibilityByCourseId = {};
  for (const row of map.values()) {
    result[String(row.course_id)] = { grade: row.grade, status: row.status };
  }
  return result;
}

export async function upsertEligibilityMarks(params: {
  studentId: string | number;
  courseId: string | number;
  marksObtained: number;
}): Promise<void> {
  const payload = {
    student_id: Number(params.studentId),
    course_id: Number(params.courseId),
    marks_obtained: params.marksObtained,
  };

  const { error } = await supabase.from("eligibility").insert(payload);
  if (error) throw error;
}

export async function fetchUsers(params?: {
  ids?: string[];
  role?: User["role"];
}): Promise<User[]> {
  if (params?.role === "admin") return [];

  const [students, faculty] = await Promise.all([
    params?.role && params.role !== "student" ? Promise.resolve<User[]>([]) : fetchStudents({ ids: params?.ids }),
    params?.role && params.role !== "faculty" ? Promise.resolve<User[]>([]) : fetchFaculty({ ids: params?.ids }),
  ]);

  return [...students, ...faculty];
}

export async function fetchStudents(params?: { ids?: Array<string | number> }): Promise<User[]> {
  const deptMap = await fetchDepartmentsMap();
  const query = supabase.from("student").select("*");

  if (params?.ids && params.ids.length > 0) {
    const results: User[] = [];
    for (const idsChunk of chunk(uniq(params.ids), 100)) {
      const { data, error } = await query.in("student_id", idsChunk as Array<number>);
      if (error) throw error;
      for (const s of data ?? []) {
        results.push({
          id: s.student_id,
          email: s.email,
          full_name: s.name,
          role: "student",
          department: deptMap.get(s.department_id) ?? null,
          completed_course_ids: s.completed_courses ?? undefined,
          created_at: new Date().toISOString(),
        });
      }
    }
    return results;
  }

  const { data, error } = await query.order("student_id", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.student_id,
    email: s.email,
    full_name: s.name,
    role: "student",
    department: deptMap.get(s.department_id) ?? null,
    completed_course_ids: s.completed_courses ?? undefined,
    created_at: new Date().toISOString(),
  }));
}

export async function fetchFaculty(params?: { ids?: Array<string | number> }): Promise<User[]> {
  const deptMap = await fetchDepartmentsMap();
  const query = supabase.from("faculty").select("*");

  if (params?.ids && params.ids.length > 0) {
    const results: User[] = [];
    for (const idsChunk of chunk(uniq(params.ids), 100)) {
      const { data, error } = await query.in("faculty_id", idsChunk as Array<number>);
      if (error) throw error;
      for (const f of data ?? []) {
        results.push({
          id: f.faculty_id,
          email: f.email,
          full_name: f.faculty_name,
          role: "faculty",
          department: deptMap.get(f.department_id) ?? null,
          created_at: new Date().toISOString(),
        });
      }
    }
    return results;
  }

  const { data, error } = await query.order("faculty_id", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((f) => ({
    id: f.faculty_id,
    email: f.email,
    full_name: f.faculty_name,
    role: "faculty",
    department: deptMap.get(f.department_id) ?? null,
    created_at: new Date().toISOString(),
  }));
}

export async function fetchFacultyByEmail(email: string): Promise<User | null> {
  const deptMap = await fetchDepartmentsMap();
  const { data, error } = await supabase
    .from("faculty")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.faculty_id,
    email: data.email,
    full_name: data.faculty_name,
    role: "faculty",
    department: deptMap.get(data.department_id) ?? null,
    created_at: new Date().toISOString(),
  };
}

export async function fetchStudentByEmail(email: string): Promise<User | null> {
  const deptMap = await fetchDepartmentsMap();
  const { data, error } = await supabase
    .from("student")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.student_id,
    email: data.email,
    full_name: data.name,
    role: "student",
    department: deptMap.get(data.department_id) ?? null,
    completed_course_ids: data.completed_courses ?? undefined,
    created_at: new Date().toISOString(),
  };
}

export async function fetchCourses(params?: { ids?: string[] }): Promise<Course[]> {
  const deptMap = await fetchDepartmentsMap();
  const queryCourses = (tableName: "course" | "courses") =>
    supabase.from(tableName as "course").select("*");

  let query = queryCourses("course");
  let usingTable: "course" | "courses" = "course";

  if (params?.ids && params.ids.length > 0) {
    const results: Course[] = [];
    for (const idsChunk of chunk(uniq(params.ids), 100)) {
      let { data, error } = await query.in("course_id", idsChunk.map((x) => Number(x)));
      if (error) {
        // Fallback to "courses" table or alternative id column
        query = queryCourses("courses");
        usingTable = "courses";
        ({ data, error } = await query.in("course_id", idsChunk.map((x) => Number(x))));
        if (error) {
          ({ data, error } = await query.in("id", idsChunk.map((x) => Number(x))));
        }
      }
      if (error) throw error;
      for (const c of data ?? []) {
        const courseId = (c as Record<string, unknown>).course_id ?? (c as Record<string, unknown>).id;
        const courseName = (c as Record<string, unknown>).course_name ?? (c as Record<string, unknown>).name;
        const departmentId = (c as Record<string, unknown>).department_id ?? (c as Record<string, unknown>).departmentId;
        const facultyId = (c as Record<string, unknown>).faculty_id ?? (c as Record<string, unknown>).facultyId;
        const creditsValue = (c as Record<string, unknown>).credits;
        const semesterValue = (c as Record<string, unknown>).semester ?? "";
        results.push({
          id: asStringId(courseId),
          code: `C${asStringId(courseId)}`,
          name: String(courseName ?? ""),
          department: deptMap.get(Number(departmentId)) ?? String(departmentId ?? ""),
          credits: typeof creditsValue === "number" ? creditsValue : 0,
          created_at: new Date().toISOString(),
          semester: String(semesterValue),
          department_id: typeof departmentId === "number" ? departmentId : undefined,
          faculty_id: typeof facultyId === "number" ? facultyId : undefined,
        });
      }
    }
    return results;
  }

  let { data, error } = await query.order("course_id", { ascending: true });
  if (error) {
    query = queryCourses("courses");
    usingTable = "courses";
    ({ data, error } = await query.order("course_id", { ascending: true }));
    if (error) {
      ({ data, error } = await query.order("id", { ascending: true }));
    }
  }
  if (error) throw error;
  return (data ?? []).map((c) => ({
    id: asStringId((c as Record<string, unknown>).course_id ?? (c as Record<string, unknown>).id),
    code: `C${asStringId((c as Record<string, unknown>).course_id ?? (c as Record<string, unknown>).id)}`,
    name: String((c as Record<string, unknown>).course_name ?? (c as Record<string, unknown>).name ?? ""),
    department: deptMap.get(Number((c as Record<string, unknown>).department_id)) ?? String((c as Record<string, unknown>).department_id ?? ""),
    credits: typeof (c as Record<string, unknown>).credits === "number" ? (c as Record<string, unknown>).credits as number : 0,
    created_at: new Date().toISOString(),
    semester: String((c as Record<string, unknown>).semester ?? ""),
    department_id: typeof (c as Record<string, unknown>).department_id === "number" ? (c as Record<string, unknown>).department_id as number : undefined,
    faculty_id: typeof (c as Record<string, unknown>).faculty_id === "number" ? (c as Record<string, unknown>).faculty_id as number : undefined,
  }));
}

export async function createCourse(input: {
  name: string;
  semester: string;
  departmentId: number;
  credits?: number;
  facultyId?: number | null;
}): Promise<void> {
  const payload = {
    course_name: input.name,
    semester: input.semester,
    department_id: input.departmentId,
    credits: typeof input.credits === "number" ? input.credits : null,
    faculty_id: typeof input.facultyId === "number" ? input.facultyId : null,
  };

  let { error } = await supabase.from("course").insert(payload);
  if (error) {
    // Fallback to "courses" table if that's where data lives
    ({ error } = await supabase.from("courses" as "course").insert(payload));
  }

  if (error) throw error;
}

export async function fetchPrerequisites(params?: { courseIds?: string[] }): Promise<Prerequisite[]> {
  const query = supabase.from("prerequisite").select("*");

  if (params?.courseIds && params.courseIds.length > 0) {
    const results: Prerequisite[] = [];
    for (const idsChunk of chunk(uniq(params.courseIds), 100)) {
      const { data, error } = await query.in("course_id", idsChunk.map((x) => Number(x)));
      if (error) throw error;
      for (const p of data ?? []) {
        results.push({
          id: asStringId(p.prereq_id),
          course_id: asStringId(p.course_id),
          prerequisite_course_id: asStringId(p.prereq_course_id),
          is_mandatory: true,
          min_grade: undefined,
          credits: p.credits,
        });
      }
    }
    return results;
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: asStringId(p.prereq_id),
    course_id: asStringId(p.course_id),
    prerequisite_course_id: asStringId(p.prereq_course_id),
    is_mandatory: true,
    min_grade: undefined,
    credits: p.credits,
  }));
}

export async function fetchEnrollments(params?: {
  studentId?: string | number;
  courseIds?: string[];
}): Promise<Enrollment[]> {
  let query = supabase.from("enrollment").select("*");

  if (params?.studentId) {
    query = query.eq("student_id", Number(params.studentId));
  }

  if (params?.courseIds && params.courseIds.length > 0) {
    const results: Enrollment[] = [];
    for (const idsChunk of chunk(uniq(params.courseIds), 100)) {
      const { data, error } = await query.in("course_id", idsChunk.map((x) => Number(x)));
      if (error) throw error;
      const eligibilityByKey = await fetchEligibilityMap({
        studentId: params.studentId,
        courseIds: idsChunk,
      });
      const courses = await fetchCourses({ ids: idsChunk });
      const semesterByCourseId = new Map(courses.map((c) => [c.id, c.semester ?? ""]));
      for (const e of data ?? []) {
        const eligibility = eligibilityByKey.get(`${e.student_id}:${e.course_id}`);
        const normalizedGrade = eligibility?.grade ?? undefined;
        const status = mapEligibilityStatus(eligibility?.status, normalizedGrade);
        results.push({
          id: asStringId(e.enrollment_id),
          student_id: e.student_id,
          course_id: asStringId(e.course_id),
          semester: semesterByCourseId.get(asStringId(e.course_id)) ?? "",
          grade: normalizedGrade,
          status,
          enroll_date: e.enroll_date,
        });
      }
    }
    return results;
  }

  const { data, error } = await query;
  if (error) throw error;
  const eligibilityByKey = await fetchEligibilityMap({ studentId: params?.studentId });
  const courses = await fetchCourses();
  const semesterByCourseId = new Map(courses.map((c) => [c.id, c.semester ?? ""]));
  return (data ?? []).map((e) => ({
    id: asStringId(e.enrollment_id),
    student_id: e.student_id,
    course_id: asStringId(e.course_id),
    semester: semesterByCourseId.get(asStringId(e.course_id)) ?? "",
    grade: eligibilityByKey.get(`${e.student_id}:${e.course_id}`)?.grade ?? undefined,
    status: mapEligibilityStatus(
      eligibilityByKey.get(`${e.student_id}:${e.course_id}`)?.status,
      eligibilityByKey.get(`${e.student_id}:${e.course_id}`)?.grade ?? undefined
    ),
    enroll_date: e.enroll_date,
  }));
}
