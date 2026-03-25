"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { fetchFacultyByEmail, fetchStudentByEmail } from "@/lib/db";
import type { User } from "@/types";

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const inFlightRef = useRef<Promise<void> | null>(null);

  const fetchUser = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setUser(null);
        return;
      }

      const email = session.user.email;
      if (!email) {
        setUser(null);
        return;
      }

      const roleFromAuth =
        (session.user.app_metadata?.role as string | undefined) ??
        (session.user.user_metadata?.role as string | undefined);

      if (roleFromAuth === "student") {
        const profile = await fetchStudentByEmail(email);
        setUser(profile);
        return;
      }

      if (roleFromAuth === "faculty") {
        const profile = await fetchFacultyByEmail(email);
        setUser(profile);
        return;
      }

      if (roleFromAuth === "admin") {
        const fullName =
          (session.user.user_metadata?.full_name as string | undefined) ??
          email.split("@")[0] ??
          "Admin";
        setUser({
          id: session.user.id,
          email,
          full_name: fullName,
          role: "admin",
          department: null,
          created_at: session.user.created_at ?? new Date().toISOString(),
        });
        return;
      }

      // Fallback: try student or faculty if role metadata is missing.
      const studentProfile = await fetchStudentByEmail(email);
      if (studentProfile) {
        setUser(studentProfile);
        return;
      }

      const facultyProfile = await fetchFacultyByEmail(email);
      setUser(facultyProfile ?? null);
    } catch {
      setUser(null);
    }
  }, []);

  const runFetchUser = useCallback(() => {
    if (inFlightRef.current) return inFlightRef.current;
    setLoading(true);
    inFlightRef.current = fetchUser()
      .catch(() => {
        // fetchUser already normalizes failures by setting user null
      })
      .finally(() => {
        inFlightRef.current = null;
        setLoading(false);
      });
    return inFlightRef.current;
  }, [fetchUser]);

  useEffect(() => {
    runFetchUser();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => {
      runFetchUser();
    });

    return () => subscription.unsubscribe();
  }, [runFetchUser]);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  return { user, loading, signIn, signOut };
}
