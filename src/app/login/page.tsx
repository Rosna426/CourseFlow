"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import {
  GitBranch,
  ArrowRight,
  Loader2,
  ShieldCheck,
  GraduationCap,
  BookOpen,
  Layers,
  Network,
  CheckCircle,
} from "lucide-react";

type Role = "admin" | "faculty" | "student";

const roles: { value: Role; label: string; icon: React.ReactNode; color: string; desc: string }[] = [
  { value: "admin", label: "Admin", icon: <ShieldCheck size={20} />, color: "from-violet-500 to-purple-600", desc: "Full system access" },
  { value: "faculty", label: "Faculty", icon: <BookOpen size={20} />, color: "from-indigo-500 to-blue-600", desc: "Course & student management" },
  { value: "student", label: "Student", icon: <GraduationCap size={20} />, color: "from-cyan-500 to-teal-600", desc: "View progress & eligibility" },
];

const floatingNodes = [
  { id: 1, label: "CS101", x: "12%", y: "18%", delay: 0 },
  { id: 2, label: "CS201", x: "38%", y: "30%", delay: 0.3 },
  { id: 3, label: "CS301", x: "22%", y: "52%", delay: 0.6 },
  { id: 4, label: "MATH101", x: "58%", y: "15%", delay: 0.2 },
  { id: 5, label: "MATH201", x: "65%", y: "42%", delay: 0.5 },
  { id: 6, label: "PHY101", x: "45%", y: "68%", delay: 0.4 },
  { id: 7, label: "CS401", x: "72%", y: "65%", delay: 0.8 },
  { id: 8, label: "ENG101", x: "15%", y: "78%", delay: 0.7 },
];

const connections = [
  { from: 1, to: 2 }, { from: 2, to: 3 }, { from: 4, to: 5 },
  { from: 2, to: 7 }, { from: 5, to: 7 }, { from: 6, to: 7 },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRole, setSelectedRole] = useState<Role>("student");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await signIn(email, password);
      router.push(`/${selectedRole}/dashboard`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("Login error:", message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 flex">
      {/* ─── LEFT SIDE: Animated Academic Illustration ─── */}
      <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden">
        {/* Background gradient */}
        <div className="absolute inset-0 bg-gradient-to-br from-violet-950 via-indigo-950 to-neutral-950" />

        {/* Subtle grid */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "50px 50px",
          }}
        />

        {/* Glow orbs */}
        <div className="absolute top-1/4 left-1/4 w-72 h-72 bg-violet-600/15 rounded-full blur-[100px]" />
        <div className="absolute bottom-1/3 right-1/4 w-64 h-64 bg-indigo-500/15 rounded-full blur-[100px]" />

        {/* Floating course nodes */}
        <div className="absolute inset-0">
          {/* SVG connections */}
          <svg className="absolute inset-0 w-full h-full">
            {connections.map((conn, i) => {
              const fromNode = floatingNodes.find((n) => n.id === conn.from)!;
              const toNode = floatingNodes.find((n) => n.id === conn.to)!;
              return (
                <motion.line
                  key={i}
                  x1={fromNode.x}
                  y1={fromNode.y}
                  x2={toNode.x}
                  y2={toNode.y}
                  stroke="rgba(139, 92, 246, 0.15)"
                  strokeWidth="1"
                  strokeDasharray="6 4"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 1.5, delay: 0.5 + i * 0.2 }}
                />
              );
            })}
          </svg>

          {floatingNodes.map((node) => (
            <motion.div
              key={node.id}
              className="absolute"
              style={{ left: node.x, top: node.y }}
              initial={{ opacity: 0, scale: 0 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: node.delay, type: "spring", stiffness: 200 }}
            >
              <motion.div
                animate={{ y: [0, -8, 0] }}
                transition={{ duration: 4 + node.delay, repeat: Infinity, ease: "easeInOut" }}
                className="px-3 py-1.5 rounded-lg bg-neutral-900/80 border border-violet-500/20 text-xs font-mono text-violet-300 shadow-lg shadow-violet-500/5"
              >
                {node.label}
              </motion.div>
            </motion.div>
          ))}
        </div>

        {/* Center content */}
        <div className="relative z-10 flex flex-col items-center justify-center w-full px-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
            className="text-center"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1, type: "spring" }}
              className="inline-flex items-center justify-center w-20 h-20 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 mb-6 shadow-2xl shadow-violet-500/30"
            >
              <Network size={36} className="text-white" />
            </motion.div>

            <h1 className="text-4xl font-bold text-white tracking-tight mb-3">
              <span className="bg-gradient-to-r from-violet-400 via-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                AcadFlow
              </span>
            </h1>
            <p className="text-neutral-400 text-lg mb-8 max-w-sm mx-auto leading-relaxed">
              Academic Dependency Management System
            </p>

            {/* Feature pills */}
            <div className="space-y-3">
              {[
                { icon: <Layers size={16} />, text: "Course prerequisite tracking" },
                { icon: <GitBranch size={16} />, text: "Dependency chain visualization" },
                { icon: <CheckCircle size={16} />, text: "Real-time eligibility checks" },
              ].map((feature, i) => (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: 0.8 + i * 0.15 }}
                  className="flex items-center gap-3 text-sm text-neutral-300"
                >
                  <span className="text-violet-400">{feature.icon}</span>
                  {feature.text}
                </motion.div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      {/* ─── RIGHT SIDE: Login Form ─── */}
      <div className="w-full lg:w-1/2 flex items-center justify-center relative">
        {/* Mobile-only gradient */}
        <div className="absolute inset-0 lg:hidden">
          <div className="absolute top-1/4 -left-20 w-72 h-72 bg-violet-600/10 rounded-full blur-[100px]" />
          <div className="absolute bottom-1/4 -right-20 w-72 h-72 bg-indigo-600/10 rounded-full blur-[100px]" />
        </div>

        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="relative z-10 w-full max-w-md px-6 sm:px-8"
        >
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 mb-3 shadow-xl shadow-violet-500/25">
              <Network size={24} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
              AcadFlow
            </h1>
          </div>

          {/* Header */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="mb-8"
          >
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Welcome back
            </h2>
            <p className="text-neutral-400 text-sm mt-2">
              Sign in to access your dashboard
            </p>
          </motion.div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Role Selector */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.3 }}
            >
              <label className="block text-sm font-medium text-neutral-300 mb-3">
                Sign in as
              </label>
              <div className="grid grid-cols-3 gap-2">
                {roles.map((role) => (
                  <motion.button
                    key={role.value}
                    type="button"
                    onClick={() => setSelectedRole(role.value)}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className={`relative flex flex-col items-center gap-1.5 p-3 rounded-xl border text-sm font-medium transition-all ${
                      selectedRole === role.value
                        ? "border-violet-500/50 bg-violet-500/10 text-white"
                        : "border-neutral-800 bg-neutral-900/50 text-neutral-400 hover:border-neutral-700 hover:text-neutral-300"
                    }`}
                  >
                    {selectedRole === role.value && (
                      <motion.div
                        layoutId="role-highlight"
                        className="absolute inset-0 rounded-xl border-2 border-violet-500/40"
                        transition={{ duration: 0.3 }}
                      />
                    )}
                    <span className={selectedRole === role.value ? "text-violet-400" : ""}>
                      {role.icon}
                    </span>
                    <span className="text-xs">{role.label}</span>
                  </motion.button>
                ))}
              </div>
              <AnimatePresence mode="wait">
                <motion.p
                  key={selectedRole}
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  className="text-xs text-neutral-500 mt-2 text-center"
                >
                  {roles.find((r) => r.value === selectedRole)?.desc}
                </motion.p>
              </AnimatePresence>
            </motion.div>

            {/* Email */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.4 }}
            >
              <label htmlFor="email" className="block text-sm font-medium text-neutral-300 mb-2">
                Email address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@university.edu"
                className="w-full px-4 py-3 bg-neutral-900/50 border border-neutral-800 rounded-xl text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20 transition-all"
              />
            </motion.div>

            {/* Password */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.5 }}
            >
              <label htmlFor="password" className="block text-sm font-medium text-neutral-300 mb-2">
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                className="w-full px-4 py-3 bg-neutral-900/50 border border-neutral-800 rounded-xl text-white placeholder-neutral-600 text-sm focus:outline-none focus:border-violet-500/50 focus:ring-1 focus:ring-violet-500/20 transition-all"
              />
            </motion.div>

            {/* Error message */}
            <AnimatePresence>
              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -5, height: 0 }}
                  animate={{ opacity: 1, y: 0, height: "auto" }}
                  exit={{ opacity: 0, y: -5, height: 0 }}
                  className="text-sm text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-2.5"
                >
                  {error}
                </motion.p>
              )}
            </AnimatePresence>

            {/* Submit */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.6 }}
            >
              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ scale: 1.02, boxShadow: "0 8px 30px rgba(124, 58, 237, 0.3)" }}
                whileTap={{ scale: 0.98 }}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-semibold text-sm hover:from-violet-500 hover:to-indigo-500 transition-all shadow-lg shadow-violet-500/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <>
                    Sign in as {roles.find((r) => r.value === selectedRole)?.label}
                    <ArrowRight size={16} />
                  </>
                )}
              </motion.button>
            </motion.div>
          </form>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            className="text-xs text-neutral-500 text-center mt-8"
          >
            No account? Contact your administrator for access.
          </motion.p>
        </motion.div>
      </div>
    </div>
  );
}
