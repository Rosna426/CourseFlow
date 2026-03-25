export type UserRole = "admin" | "faculty" | "student";

export interface User {
  id: string | number;
  email: string;
  full_name: string;
  role: UserRole;
  department?: string | null;
  completed_course_ids?: number[];
  created_at: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  department: string;
  credits: number;
  description?: string;
  created_at: string;
  semester?: string;
  department_id?: number;
  faculty_id?: number | null;
}

export interface Prerequisite {
  id: string;
  course_id: string;
  prerequisite_course_id: string;
  is_mandatory: boolean;
  min_grade?: string;
  credits?: number;
  course?: Course;
  prerequisite_course?: Course;
}

export interface Enrollment {
  id: string;
  student_id: string | number;
  course_id: string;
  semester: string;
  grade?: string;
  status: "enrolled" | "completed" | "dropped" | "failed";
  enroll_date?: string;
  course?: Course;
  student?: User;
}

export interface EligibilityCheck {
  course_id: string;
  student_id: string;
  is_eligible: boolean;
  missing_prerequisites: string[];
  completed_prerequisites: string[];
}
