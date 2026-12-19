/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        forest: {
          DEFAULT: '#174D3B',
          dark: '#113A2C',
          light: '#1F634C',
        },
        emeraldBrand: {
          DEFAULT: '#22966B',
          light: '#2EB07F',
          dark: '#197553',
        },
        sage: {
          DEFAULT: '#A8C8B5',
          light: '#C5DDD0',
          dark: '#85AE96',
        },
        mint: {
          DEFAULT: '#E9F4ED',
          soft: '#F2F9F5',
        },
        ivory: '#F7F6F0',
        cream: '#F0EFE7',
        beige: '#E9E5D9',
        charcoal: '#252B27',
        mutedGrey: '#777E78',
        accentOrange: '#E89A55',
        accentYellow: '#F5D98B',
        accentRed: '#E58B83',
      },
      fontFamily: {
        sans: ['Inter', 'Manrope', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(23, 77, 59, 0.05), 0 1px 2px -1px rgba(23, 77, 59, 0.03)',
        elevated: '0 10px 25px -5px rgba(23, 77, 59, 0.08), 0 4px 10px -4px rgba(23, 77, 59, 0.04)',
      },
    },
  },
  plugins: [],
}
