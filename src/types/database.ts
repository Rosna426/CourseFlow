export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          role: "admin" | "faculty" | "student";
          department: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          email: string;
          full_name: string;
          role: "admin" | "faculty" | "student";
          department?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          role?: "admin" | "faculty" | "student";
          department?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      // Domain tables (actual schema)
      student: {
        Row: {
          student_id: number;
          name: string;
          email: string;
          year: number;
          department_id: number;
          completed_courses: number[] | null;
        };
        Insert: {
          student_id?: number;
          name: string;
          email: string;
          year: number;
          department_id: number;
          completed_courses?: number[] | null;
        };
        Update: {
          student_id?: number;
          name?: string;
          email?: string;
          year?: number;
          department_id?: number;
          completed_courses?: number[] | null;
        };
        Relationships: [];
      };
      faculty: {
        Row: {
          faculty_id: number;
          faculty_name: string;
          department_id: number;
          email: string;
        };
        Insert: {
          faculty_id?: number;
          faculty_name: string;
          department_id: number;
          email: string;
        };
        Update: {
          faculty_id?: number;
          faculty_name?: string;
          department_id?: number;
          email?: string;
        };
        Relationships: [];
      };
      department: {
        Row: {
          department_id: number;
          department_name: string;
        };
        Insert: {
          department_id?: number;
          department_name: string;
        };
        Update: {
          department_id?: number;
          department_name?: string;
        };
        Relationships: [];
      };

      course: {
        Row: {
          course_id: number;
          course_name: string;
          credits: number | null;
          semester: string;
          department_id: number;
          faculty_id: number | null;
        };
        Insert: {
          course_id?: number;
          course_name: string;
          credits?: number | null;
          semester: string;
          department_id: number;
          faculty_id?: number | null;
        };
        Update: {
          course_id?: number;
          course_name?: string;
          credits?: number | null;
          semester?: string;
          department_id?: number;
          faculty_id?: number | null;
        };
        Relationships: [];
      };
      prerequisite: {
        Row: {
          prereq_id: number;
          course_id: number;
          prereq_course_id: number;
          credits: number;
        };
        Insert: {
          prereq_id?: number;
          course_id: number;
          prereq_course_id: number;
          credits: number;
        };
        Update: {
          prereq_id?: number;
          course_id?: number;
          prereq_course_id?: number;
          credits?: number;
        };
        Relationships: [];
      };
      enrollment: {
        Row: {
          enrollment_id: number;
          student_id: number;
          course_id: number;
          enroll_date: string;
        };
        Insert: {
          enrollment_id?: number;
          student_id: number;
          course_id: number;
          enroll_date: string;
        };
        Update: {
          enrollment_id?: number;
          student_id?: number;
          course_id?: number;
          enroll_date?: string;
        };
        Relationships: [];
      };
      eligibility: {
        Row: {
          eligibility_id: number;
          student_id: number;
          course_id: number;
          marks_obtained: number | null;
          grade: string | null;
          status: string | null;
        };
        Insert: {
          eligibility_id?: number;
          student_id: number;
          course_id: number;
          marks_obtained?: number | null;
          grade?: string | null;
          status?: string | null;
        };
        Update: {
          eligibility_id?: number;
          student_id?: number;
          course_id?: number;
          marks_obtained?: number | null;
          grade?: string | null;
          status?: string | null;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
}
