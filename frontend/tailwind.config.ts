import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
        },
      },
      fontFamily: {
        sans: [
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'Roboto',
          '"Helvetica Neue"',
          'Arial',
          '"Noto Sans"',
          'sans-serif',
        ],
      },
      boxShadow: {
        field: '0 1px 2px 0 rgba(17, 24, 39, 0.04)',
        footer: '0 -4px 16px -4px rgba(17, 24, 39, 0.06)',
        sheet: '0 1px 3px 0 rgba(17, 24, 39, 0.04), 0 12px 32px -12px rgba(17, 24, 39, 0.08)',
      },
    },
  },
  plugins: [],
};

export default config;
