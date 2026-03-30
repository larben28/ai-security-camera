/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Industrial dark palette
        steel: {
          950: '#080c10',
          900: '#0d1117',
          800: '#131920',
          700: '#1a2332',
          600: '#243040',
          500: '#2e3d52',
          400: '#3d5068',
          300: '#506480',
        },
        amber: {
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
        },
        danger: {
          400: '#f87171',
          500: '#ef4444',
          600: '#dc2626',
          700: '#b91c1c',
        },
        safe: {
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
        },
        warning: {
          400: '#fb923c',
          500: '#f97316',
        },
        cyan: {
          400: '#22d3ee',
          500: '#06b6d4',
        }
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
        sans: ['Rajdhani', 'system-ui', 'sans-serif'],
        display: ['Orbitron', 'monospace'],
      },
      boxShadow: {
        'glow-red': '0 0 20px rgba(239,68,68,0.4)',
        'glow-amber': '0 0 20px rgba(251,191,36,0.4)',
        'glow-green': '0 0 20px rgba(34,197,94,0.3)',
        'glow-cyan': '0 0 20px rgba(6,182,212,0.3)',
        'panel': '0 4px 24px rgba(0,0,0,0.6)',
      },
      animation: {
        'pulse-fast': 'pulse 0.8s cubic-bezier(0.4,0,0.6,1) infinite',
        'scan': 'scan 3s linear infinite',
        'flicker': 'flicker 4s infinite',
      },
      keyframes: {
        scan: {
          '0%': { backgroundPosition: '0 -100%' },
          '100%': { backgroundPosition: '0 200%' },
        },
        flicker: {
          '0%,100%': { opacity: 1 },
          '92%': { opacity: 1 },
          '93%': { opacity: 0.7 },
          '94%': { opacity: 1 },
          '96%': { opacity: 0.8 },
          '97%': { opacity: 1 },
        }
      },
      backgroundImage: {
        'grid-pattern': "linear-gradient(rgba(30,50,70,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(30,50,70,0.3) 1px, transparent 1px)",
        'scanlines': "repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,0,0,0.03) 2px, rgba(0,0,0,0.03) 4px)",
      },
      backgroundSize: {
        'grid': '40px 40px',
      }
    }
  },
  plugins: []
}
