import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F7F5F0",
        ink: "#1A2333",
        trust: { 50: "#EEF3FF", 600: "#2B4BD7", 700: "#223AA8" },
        match: { 400: "#F5B544", 500: "#E99A1F" },
        sage: "#1E6B45",
        brick: "#C4503C",
      },
      fontFamily: {
        display: ["var(--font-display)", "Sora", "Inter", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "Inter", "system-ui", "sans-serif"],
      },
      borderRadius: { xl: "0.875rem", "2xl": "1.25rem" },
      boxShadow: { card: "0 1px 2px rgba(26,35,51,.06), 0 8px 24px -12px rgba(26,35,51,.25)" },
    },
  },
  plugins: [],
};
export default config;
