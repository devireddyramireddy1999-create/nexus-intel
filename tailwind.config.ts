import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: {
      center: true,
      padding: "1rem",
      screens: {
        "2xl": "1480px",
      },
    },
    extend: {
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        nexus: {
          champagne: "#FF3B47",
          gold: "#E10613",
          bronze: "#5A0A10",
          violet: "#A855F7",
          platinum: "#EEF1F6",
          graphite: "#07090D",
          steel: "#131820",
          ember: "#FFC81F",
          good: "#22E07A",
          danger: "#FF3B5C",
          purple: "#A855F7",
          carbon: "#07090D",
          panel: "#0D1117",
          raised: "#131820",
          line: "#1E2530",
        },
      },
      boxShadow: {
        glow: "0 0 24px rgba(255, 30, 45, 0.18)",
        "glow-blue": "0 0 36px rgba(168, 85, 247, 0.16)",
        panel: "0 18px 48px rgba(0, 0, 0, 0.55)",
      },
      backgroundImage: {
        "scan-lines": "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px)",
      },
      fontFamily: {
        sans: ["Barlow", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Saira Semi Condensed", "Barlow", "ui-sans-serif", "sans-serif"],
      },
      keyframes: {
        shimmer: {
          "0%": { transform: "translateX(-120%)" },
          "100%": { transform: "translateX(120%)" },
        },
        pulseRing: {
          "0%, 100%": { opacity: "0.4", transform: "scale(0.98)" },
          "50%": { opacity: "0.85", transform: "scale(1.02)" },
        },
      },
      animation: {
        shimmer: "shimmer 2.8s ease-in-out infinite",
        "pulse-ring": "pulseRing 3s ease-in-out infinite",
      },
    },
  },
  plugins: [animate],
} satisfies Config;
