/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: '#0a0a0a',
        paper: '#ffffff',
        mist: '#f4f4f5',
        slate: '#71717a',
        line: '#e4e4e7',
      },
    },
  },
  plugins: [],
}
