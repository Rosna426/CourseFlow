"use client";

import { motion } from "framer-motion";

interface MagicGradientBorderProps {
  children: React.ReactNode;
  className?: string;
}

export function MagicGradientBorder({ children, className }: MagicGradientBorderProps) {
  return (
    <div className={`relative group ${className}`}>
      <div className="absolute -inset-0.5 bg-gradient-to-r from-violet-600 to-indigo-600 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 blur" />
      <div className="relative bg-neutral-900 rounded-xl">
        {children}
      </div>
    </div>
  );
}

interface ShimmerButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  className?: string;
  type?: "button" | "submit";
}

export function ShimmerButton({ children, onClick, className, type = "button" }: ShimmerButtonProps) {
  return (
    <motion.button
      type={type}
      onClick={onClick}
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.98 }}
      className={`relative inline-flex items-center justify-center px-6 py-3 overflow-hidden font-semibold text-white rounded-lg group ${className}`}
    >
      <span className="absolute inset-0 w-full h-full bg-gradient-to-r from-violet-600 via-indigo-600 to-violet-600 bg-[length:200%_100%] animate-shimmer" />
      <span className="relative z-10">{children}</span>
    </motion.button>
  );
}

interface AnimatedGradientTextProps {
  children: React.ReactNode;
  className?: string;
}

export function AnimatedGradientText({ children, className }: AnimatedGradientTextProps) {
  return (
    <span
      className={`bg-gradient-to-r from-violet-400 via-indigo-400 to-violet-400 bg-[length:200%_100%] animate-shimmer bg-clip-text text-transparent ${className}`}
    >
      {children}
    </span>
  );
}

interface PulsingDotProps {
  color?: string;
}

export function PulsingDot({ color = "bg-emerald-400" }: PulsingDotProps) {
  return (
    <span className="relative flex h-2.5 w-2.5">
      <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${color} opacity-75`} />
      <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${color}`} />
    </span>
  );
}

interface NumberTickerProps {
  value: number;
  className?: string;
}

export function NumberTicker({ value, className }: NumberTickerProps) {
  return (
    <motion.span
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className={className}
    >
      <motion.span
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.8 }}
      >
        {value}
      </motion.span>
    </motion.span>
  );
}
