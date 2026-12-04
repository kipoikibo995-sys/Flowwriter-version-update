/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.{ts,tsx}', './components/**/*.{ts,tsx}', './services/**/*.ts'],
  important: '#writeflow-portal-container',
  theme: {
    extend: {
      colors: { canvas: '#F0F2F5', forest: '#0F2922', orange: { DEFAULT: '#C75D2C', hover: '#A84B20', 50: '#fff7ed', 500: '#f97316', 800: '#9a3412', 900: '#7c2d12' }, cream: '#E0C9A6', success: '#10B981', error: '#EF4444' },
      fontFamily: { serif: ['Prata', 'serif'], sans: ['Archivo', 'sans-serif'], book: ['Merriweather', 'serif'] },
      boxShadow: { paper: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 0 0 1px rgba(0,0,0,0.02)' },
    },
  },
  corePlugins: { preflight: false },
};
