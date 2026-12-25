/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        canvas: "#0a0a0c",
        surface: {
          DEFAULT: "#111114",
          elevated: "#16161a",
          hover: "#1c1c21",
          pressed: "#222228",
        },
        line: {
          DEFAULT: "rgba(255, 255, 255, 0.07)",
          strong: "rgba(255, 255, 255, 0.13)",
          subtle: "rgba(255, 255, 255, 0.045)",
        },
        accent: {
          emerald: "#22c55e",
          mint: "#34d399",
          sky: "#38bdf8",
          amber: "#f59e0b",
          rose: "#f43f5e",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI Variable",
          "Segoe UI",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "JetBrains Mono",
          "Cascadia Code",
          "SF Mono",
          "Consolas",
          "ui-monospace",
          "monospace",
        ],
      },
      boxShadow: {
        panel: "inset 0 1px 0 0 rgba(255,255,255,0.045), 0 1px 2px 0 rgba(0,0,0,0.4)",
        elevated: "inset 0 1px 0 0 rgba(255,255,255,0.06), 0 8px 30px -8px rgba(0,0,0,0.65)",
        control: "inset 0 1px 0 0 rgba(255,255,255,0.06), 0 1px 1px 0 rgba(0,0,0,0.3)",
      },
    },
  },
  plugins: [],
};
