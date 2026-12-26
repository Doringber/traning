/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Sora", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Fraunces", "Georgia", "serif"],
      },
      colors: {
        ink: {
          950: "#07090d",
          900: "#0c1016",
          800: "#141b24",
          700: "#1c2633",
        },
        gold: {
          300: "#e8d5a3",
          400: "#d4b56a",
          500: "#c4a15a",
        },
      },
      boxShadow: {
        stage: "0 30px 80px rgba(0,0,0,0.45)",
      },
    },
  },
  plugins: [],
};
