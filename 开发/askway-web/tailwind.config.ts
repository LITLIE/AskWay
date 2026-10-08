import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // 关闭 Tailwind 的 preflight，避免与 MUI 全局样式冲突
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#0B6E99',
          light: '#3D9DC4',
          dark: '#074A68',
        },
      },
    },
  },
  plugins: [],
};

export default config;
