/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brass: { 50: "#faf6ec", 100: "#f3ead2", 200: "#e6d4a3", 300: "#d8bc71", 400: "#cba648", 500: "#b98a2f", 600: "#9a6d24", 700: "#7b5420", 800: "#5f411d", 900: "#463019" },
        ink: { 800: "#23252b", 900: "#191b20", 950: "#101216" },
      },
      boxShadow: {
        glow: "0 0 12px 3px rgba(234, 179, 8, 0.55)",
        glowRed: "0 0 12px 3px rgba(239, 68, 68, 0.45)",
      },
    },
  },
  plugins: [],
};
