import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { createTheme, ThemeProvider, CssBaseline, useMediaQuery } from '@mui/material';
import { theme } from './theme';
type Appearance = 'system' | 'light' | 'dark';
type FontSize = 'small' | 'standard' | 'large';
const Context = createContext({ appearance: 'system' as Appearance, fontSize: 'standard' as FontSize, setAppearance: (_v: Appearance) => { }, setFontSize: (_v: FontSize) => { } });
function stored(key: string, fallback: string) { try {
    return localStorage.getItem(key) ?? fallback;
}
catch {
    return fallback;
} }
export function ProductPreferences({ children }: {
    children: ReactNode;
}) { const [appearance, setAppearance] = useState<Appearance>(() => { const v = stored('askway.appearance', 'system'); return v === 'light' || v === 'dark' ? v : 'system'; }), [fontSize, setFontSize] = useState<FontSize>(() => { const v = stored('askway.font-size', 'standard'); return v === 'small' || v === 'large' ? v : 'standard'; }); const systemDark = useMediaQuery('(prefers-color-scheme: dark)'); const dark = appearance === 'dark' || appearance === 'system' && systemDark; useEffect(() => { try {
    localStorage.setItem('askway.appearance', appearance);
    localStorage.setItem('askway.font-size', fontSize);
}
catch { } document.documentElement.dataset.appearance = dark ? 'dark' : 'light'; document.documentElement.style.fontSize = fontSize === 'large' ? '19px' : fontSize === 'small' ? '15px' : '16px'; }, [appearance, fontSize, dark]); const current = useMemo(() => createTheme(theme, { palette: dark ? { mode: 'dark', primary: { main: '#79c9eb', dark: '#9ed9f0', contrastText: '#082d3d' }, background: { default: '#0c202b', paper: '#15313d' }, text: { primary: '#edf3f4', secondary: '#b7cbd0' }, divider: '#39525c', action: {active:'#d6e6eb',hover:'rgba(255,255,255,.08)',selected:'rgba(255,255,255,.14)',disabled:'#8fa8b1',disabledBackground:'#2b4552'}, success:{main:'#81d49b',contrastText:'#082d3d'}, warning:{main:'#efb96a',contrastText:'#082d3d'}, error:{main:'#ffa09b'}, info:{main:'#84d2ef'} } : { mode: 'light', background: { default: '#faf9f6', paper: '#ffffff' }, text: { primary: '#173441', secondary: '#52646d' } } }), [dark]); return <Context.Provider value={{ appearance, fontSize, setAppearance, setFontSize }}><ThemeProvider theme={current}><CssBaseline />{children}</ThemeProvider></Context.Provider>; }
export const useProductPreferences = () => useContext(Context);
