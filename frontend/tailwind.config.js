/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#fff7ed",
          100: "#ffedd5",
          200: "#fed7aa",
          300: "#fdba74",
          400: "#fb923c",
          500: "#f97316",
          600: "#ea580c",
          700: "#c2410c",
          800: "#9a3412",
          900: "#7c2d12",
        },
      },
      fontFamily: {
        sans: [
          "Plus Jakarta Sans",
          "Noto Sans Bengali",
          "system-ui",
          "-apple-system",
          "sans-serif",
        ],
        display: ["Playfair Display", "Noto Sans Bengali", "Georgia", "serif"],
        editorial: ["Lora", "Noto Sans Bengali", "Georgia", "serif"],
        mono: [
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "Noto Sans Bengali",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
};
