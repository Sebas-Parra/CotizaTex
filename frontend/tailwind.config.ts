import type { Config } from 'tailwindcss';

/** Paleta café de CotizaTex. */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cafe: { DEFAULT: '#271A16', medio: '#9D795F' },
        arena: { DEFAULT: '#DEBB96', clara: '#E8CEB7' },
        piedra: '#C9B5AC',
        crema: '#EEE6E3',
      },
      fontFamily: { sans: ['var(--fuente)', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
export default config;
