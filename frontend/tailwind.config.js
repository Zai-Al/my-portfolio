// Copyright (c) 2026 Zainab Alawi. All rights reserved.

const { colors } = require("./lib/theme");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors,
      fontFamily: {
        // IBM Plex Sans Arabic fills in the Arabic letters on /ar (the others have none).
        // The roles each font plays are the type scale in app/globals.css.
        display: ["Space Grotesk", "IBM Plex Sans Arabic", "sans-serif"],
        mono: ["JetBrains Mono", "IBM Plex Mono", "IBM Plex Sans Arabic", "monospace"],
        body: ["IBM Plex Sans", "IBM Plex Sans Arabic", "sans-serif"],
      },
      // A dot running down the line between two "How it works" layers: data on its way.
      keyframes: {
        flow: {
          "0%": { transform: "translateY(0)", opacity: "0" },
          "25%, 75%": { opacity: "1" },
          "100%": { transform: "translateY(1.25rem)", opacity: "0" },
        },
      },
      animation: { flow: "flow 1.8s ease-in-out infinite" },
    },
  },
  plugins: [],
};
