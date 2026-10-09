import { createTheme } from '@mui/material/styles';

/**
 * MUI 主题（与 Tailwind 品牌色对齐）
 */
export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#0B6E99',
      light: '#3D9DC4',
      dark: '#074A68',
    },
    secondary: {
      main: '#E8A33D',
    },
    background: {
      default: '#f4f6f8',
      paper: '#ffffff',
    },
  },
  typography: {
    fontFamily: ['Roboto', 'Helvetica', 'Arial', 'PingFang SC', 'Microsoft YaHei', 'sans-serif'].join(','),
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
  },
  shape: {
    borderRadius: 10,
  },
});
