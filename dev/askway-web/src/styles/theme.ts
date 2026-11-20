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
    warning: { main: '#A65408' },
  },
  typography: {
    fontFamily: ['Roboto', 'Helvetica', 'Arial', 'PingFang SC', 'Microsoft YaHei', 'sans-serif'].join(','),
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
    body1: { lineHeight: 1.6 },
    body2: { lineHeight: 1.6 },
  },
  shape: {
    borderRadius: 10,
  },
  transitions: {
    duration: { shortest: 100, shorter: 120, short: 150, standard: 200, complex: 200, enteringScreen: 200, leavingScreen: 160 },
  },
  components: {
    MuiTypography: { styleOverrides: { root: { overflowWrap: 'anywhere' } } },
    MuiButton: { styleOverrides: { root: { minHeight: 48, minWidth: 48, maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.4,
      '&:focus-visible': { outline: '2px solid #074A68', outlineOffset: 2 } } } },
    MuiIconButton: { styleOverrides: { root: { minHeight: 48, minWidth: 48 } } },
    MuiChip: { styleOverrides: { root: { height: 'auto', minHeight: 24, maxWidth: '100%' }, label: { whiteSpace: 'normal', overflowWrap: 'anywhere', paddingTop: 4, paddingBottom: 4 } } },
    MuiDialog: { styleOverrides: { paper: ({ theme }) => ({
      maxHeight: 'calc(100% - 32px)',
      [theme.breakpoints.down('sm')]: { margin: 16, width: 'calc(100% - 32px)', maxWidth: 'calc(100% - 32px)' },
    }) } },
    MuiDialogTitle: { styleOverrides: { root: { overflowWrap: 'anywhere', fontSize: '1.125rem', lineHeight: 1.5 } } },
    MuiDialogActions: { styleOverrides: { root: ({ theme }) => ({ gap: 8, flexWrap: 'wrap',
      [theme.breakpoints.down('sm')]: { flexDirection: 'column', alignItems: 'stretch', '& > .MuiButton-root': { width: '100%', marginLeft: 0 } },
    }) } },
    MuiListItemText: { styleOverrides: { primary: { overflowWrap: 'anywhere' }, secondary: { overflowWrap: 'anywhere' } } },
  },
});
