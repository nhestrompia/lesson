import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-body)", "sans-serif"],
        display: ["var(--font-display)", "sans-serif"]
      },
      colors: {
        ink: "oklch(var(--ink) / <alpha-value>)",
        paper: "oklch(var(--paper) / <alpha-value>)",
        muted: "oklch(var(--muted) / <alpha-value>)",
        line: "oklch(var(--line) / <alpha-value>)",
        moss: "oklch(var(--moss) / <alpha-value>)",
        clay: "oklch(var(--clay) / <alpha-value>)",
        blue: "oklch(var(--blue) / <alpha-value>)"
      },
      boxShadow: {
        soft: "0 24px 80px oklch(0.2 0.03 150 / 0.12)"
      }
    }
  },
  plugins: []
};

export default config;
