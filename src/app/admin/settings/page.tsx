"use client";

import { useState } from "react";
import DashboardShell from "@/components/DashboardShell";
import AnimatedCard from "@/components/AnimatedCard";
import { PageContainer, SectionHeader, GradientButton } from "@/components/ui";
import { PulsingDot } from "@/components/magic-ui";
import { Save, Shield, Bell, Database, Globe } from "lucide-react";
import { motion } from "framer-motion";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState({
    enforcePrerequisites: true,
    allowOverrides: false,
    autoEligibilityCheck: true,
    emailNotifications: true,
    maxChainDepth: 5,
    gradingScale: "letter",
    academicYear: "2025-2026",
    currentSemester: "Spring",
  });

  return (
    <DashboardShell role="admin" title="Settings" subtitle="System configuration" userName="Admin User">
      <PageContainer>
        <SectionHeader
          title="System Settings"
          description="Configure system-wide preferences and policies"
          action={
            <GradientButton>
              <span className="flex items-center gap-2">
                <Save size={16} />
                Save Changes
              </span>
            </GradientButton>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Academic Settings */}
          <AnimatedCard delay={0.1} hover={false}>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-violet-500/10 flex items-center justify-center">
                <Globe size={20} className="text-violet-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Academic Settings</h3>
                <p className="text-xs text-neutral-500">Term and grading configuration</p>
              </div>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-2">Academic Year</label>
                <input
                  type="text"
                  value={settings.academicYear}
                  onChange={(e) => setSettings({ ...settings, academicYear: e.target.value })}
                  className="w-full px-4 py-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white focus:outline-none focus:border-violet-500/50 transition-colors"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-2">Current Semester</label>
                <select
                  value={settings.currentSemester}
                  onChange={(e) => setSettings({ ...settings, currentSemester: e.target.value })}
                  className="w-full px-4 py-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white focus:outline-none focus:border-violet-500/50 transition-colors"
                >
                  <option value="Fall">Fall</option>
                  <option value="Spring">Spring</option>
                  <option value="Summer">Summer</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-neutral-300 mb-2">Max Prerequisite Chain Depth</label>
                <input
                  type="number"
                  value={settings.maxChainDepth}
                  onChange={(e) => setSettings({ ...settings, maxChainDepth: Number(e.target.value) })}
                  min={1}
                  max={10}
                  className="w-full px-4 py-2.5 bg-neutral-950 border border-neutral-800 rounded-lg text-sm text-white focus:outline-none focus:border-violet-500/50 transition-colors"
                />
              </div>
            </div>
          </AnimatedCard>

          {/* Policy Settings */}
          <AnimatedCard delay={0.2} hover={false}>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                <Shield size={20} className="text-indigo-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Policy Settings</h3>
                <p className="text-xs text-neutral-500">Prerequisite enforcement rules</p>
              </div>
            </div>
            <div className="space-y-4">
              {[
                { key: "enforcePrerequisites", label: "Enforce Prerequisites", desc: "Block enrollment if prerequisites not met" },
                { key: "allowOverrides", label: "Allow Faculty Overrides", desc: "Let faculty override prerequisite blocks" },
                { key: "autoEligibilityCheck", label: "Auto Eligibility Check", desc: "Automatically check eligibility on enrollment" },
              ].map((item) => (
                <div key={item.key} className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/30">
                  <div>
                    <p className="text-sm font-medium text-white">{item.label}</p>
                    <p className="text-xs text-neutral-500">{item.desc}</p>
                  </div>
                  <button
                    onClick={() =>
                      setSettings((prev) => ({ ...prev, [item.key]: !prev[item.key as keyof typeof prev] }))
                    }
                    className={`relative w-11 h-6 rounded-full transition-colors ${
                      settings[item.key as keyof typeof settings] ? "bg-violet-600" : "bg-neutral-700"
                    }`}
                  >
                    <motion.div
                      animate={{ x: settings[item.key as keyof typeof settings] ? 20 : 2 }}
                      className="absolute top-1 w-4 h-4 rounded-full bg-white"
                    />
                  </button>
                </div>
              ))}
            </div>
          </AnimatedCard>

          {/* Notification Settings */}
          <AnimatedCard delay={0.3} hover={false}>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center">
                <Bell size={20} className="text-amber-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Notifications</h3>
                <p className="text-xs text-neutral-500">Alert preferences</p>
              </div>
            </div>
            <div className="flex items-center justify-between p-3 rounded-lg bg-neutral-800/30">
              <div>
                <p className="text-sm font-medium text-white">Email Notifications</p>
                <p className="text-xs text-neutral-500">Receive alerts for system events</p>
              </div>
              <button
                onClick={() => setSettings((prev) => ({ ...prev, emailNotifications: !prev.emailNotifications }))}
                className={`relative w-11 h-6 rounded-full transition-colors ${
                  settings.emailNotifications ? "bg-violet-600" : "bg-neutral-700"
                }`}
              >
                <motion.div
                  animate={{ x: settings.emailNotifications ? 20 : 2 }}
                  className="absolute top-1 w-4 h-4 rounded-full bg-white"
                />
              </button>
            </div>
          </AnimatedCard>

          {/* Database Info */}
          <AnimatedCard delay={0.4} hover={false}>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <Database size={20} className="text-emerald-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white">Database</h3>
                <p className="text-xs text-neutral-500">Connection status</p>
              </div>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-neutral-400">Provider</span>
                <span className="text-sm text-white">Supabase PostgreSQL</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-neutral-400">Status</span>
                <div className="flex items-center gap-2">
                  <PulsingDot color="bg-emerald-400" />
                  <span className="text-sm text-emerald-400">Connected</span>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-neutral-400">Tables</span>
                <span className="text-sm text-white">4 active</span>
              </div>
            </div>
          </AnimatedCard>
        </div>
      </PageContainer>
    </DashboardShell>
  );
}
