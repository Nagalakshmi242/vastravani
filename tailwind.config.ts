import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        taupe: "#b7a89a",
        beige: "#e8dcc6",
        burgundy: "#722f37",
        "warm-white": "#FAF8F4",
        charcoal: "#292522",
      },
      fontFamily: {
        sans: [
          "var(--font-sans)",
          "var(--font-telugu)",
          "var(--font-tamil)",
          "var(--font-kannada)",
          "var(--font-devanagari)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
      },
      borderRadius: {
        DEFAULT: "0.75rem",
      },
    },
  },
  plugins: [],
};

export default config;
