/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.{ts,tsx}', './components/**/*.{ts,tsx}', './services/**/*.ts'],
  important: '#writeflow-portal-container',
  theme: {
    extend: {
      colors: {
        // PANTONE 14-4812 TCX Aqua Splash and the tones built around it
        aqua: { DEFAULT: '#86CFD0', soft: '#DDF2F2' },
        canvas: '#EEF7F7',
        ink: '#0D3B40',                                   // text and dark surfaces
        brand: { DEFAULT: '#17797F', hover: '#115E63' },  // deep aqua, readable under white text
        success: '#10B981',
        error: '#EF4444',
      },
      fontFamily: { serif: ['Prata', 'serif'], sans: ['Archivo', 'sans-serif'], book: ['Merriweather', 'serif'] },
      boxShadow: { paper: '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 0 0 1px rgba(0,0,0,0.02)' },
    },
  },
  corePlugins: { preflight: false },
};
