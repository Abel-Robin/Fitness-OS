/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#08090a',
          900: '#0b0d0f',
          850: '#101316',
          800: '#14181c',
          750: '#191e23',
          700: '#20262c',
          600: '#2b333a',
          500: '#3a444d',
          400: '#556069',
          300: '#79848d',
          200: '#a4adb5',
          100: '#cfd5da',
          50: '#eef1f3',
        },
        lime: {
          50: '#f5ffe0',
          100: '#e9ffb8',
          200: '#d6ff80',
          300: '#bffc4a',
          400: '#a8f21c',
          500: '#8fd900',
          600: '#6fae00',
          700: '#548400',
          800: '#3d6100',
          900: '#2c4600',
        },
        ember: '#ff5c39',
        violet: '#8b7bff',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,0.04) inset, 0 18px 40px -24px rgba(0,0,0,0.9)',
        glow: '0 0 0 1px rgba(168,242,28,0.35), 0 0 28px -4px rgba(168,242,28,0.35)',
        lift: '0 24px 60px -30px rgba(0,0,0,0.95)',
      },
      borderRadius: { xl2: '1.25rem' },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': { '0%': { opacity: '0' }, '100%': { opacity: '1' } },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        pulseRing: {
          '0%': { boxShadow: '0 0 0 0 rgba(168,242,28,0.45)' },
          '70%': { boxShadow: '0 0 0 12px rgba(168,242,28,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(168,242,28,0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .35s cubic-bezier(.2,.8,.2,1) both',
        'fade-in': 'fade-in .25s ease-out both',
        'pop-in': 'pop-in .18s ease-out both',
        'pulse-ring': 'pulseRing 2s ease-out infinite',
      },
    },
  },
  plugins: [],
};
