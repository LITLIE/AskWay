import { Outlet, NavLink, useLocation } from 'react-router-dom';
import { AppBar, Avatar, Box, Button, Chip, Container, LinearProgress, Tab, Tabs, Toolbar, Typography } from '@mui/material';
import ExploreOutlined from '@mui/icons-material/ExploreOutlined';
import ForumOutlined from '@mui/icons-material/ForumOutlined';
import RouteOutlined from '@mui/icons-material/RouteOutlined';
import LuggageOutlined from '@mui/icons-material/LuggageOutlined';
import PersonOutline from '@mui/icons-material/PersonOutline';
import { useAppContext } from '../state/AppContext';
import GlobalFeedback from './GlobalFeedback';
import AuthDialog from './AuthDialog';
import VersionConflictDialog from './VersionConflictDialog';
import BrandMark from './BrandMark';
const entries = [['/discover', '发现', ExploreOutlined], ['/community', '社区', ForumOutlined], ['/plan', '问途', RouteOutlined], ['/trips', '行程', LuggageOutlined], ['/me', '我的', PersonOutline]] as const;
export default function MainLayout() {
    const { pathname } = useLocation();
    const { backend, user, openAuth, busy } = useAppContext();
    const current = entries.find(([p]) => pathname.startsWith(p))?.[0] ?? '/me';
    return <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
    <a className="skip-link" href="#main-content">跳到主要内容</a><AppBar position="sticky" elevation={0} color="transparent" className="product-header"><Toolbar sx={{ gap: 2, px: { xs: 2, md: 4 }, minHeight: 76 }}><Box component={NavLink} to="/discover" className="brand-link"><BrandMark /><Box><Typography component="span" sx={{ fontWeight: 700, fontSize: 21, letterSpacing: 2 }}>问途</Typography><Typography component="span" sx={{ ml: 1, fontSize: 12, letterSpacing: 1.5 }}>ASKWAY</Typography></Box></Box><Tabs value={current} aria-label="主导航" sx={{ ml: 4, display: { xs: 'none', md: 'flex' }, flexGrow: 1 }}>{entries.map(([url, label, Icon]) => <Tab key={url} value={url} label={label} icon={<Icon fontSize="small" aria-hidden="true"/>} iconPosition="start" component={NavLink} to={url}/>)}</Tabs><Box sx={{ flexGrow: { xs: 1, md: 0 } }}/><Chip size="small" component={NavLink} to="/me" clickable variant="outlined" label={backend === 'up' ? '服务已连接' : backend === 'down' ? '连接已断开' : '正在连接'} color={backend === 'up' ? 'success' : 'default'} sx={{ display: { xs: 'none', sm: 'flex' } }}/>{user ? <Button component={NavLink} to="/me" startIcon={<Avatar sx={{ width: 28, height: 28, bgcolor: 'primary.main', fontSize: 14 }}>{user.nickname.slice(0, 1)}</Avatar>}>{user.nickname}</Button> : <Button variant="contained" onClick={openAuth}>登录</Button>}</Toolbar>{busy && <LinearProgress aria-label="正在处理" color="secondary"/>}</AppBar><GlobalFeedback /><Container id="main-content" component="main" className="app-main-content" maxWidth="xl" tabIndex={-1} sx={{ py: { xs: 2, md: 4 }, pb: { xs: 0, md: 5 }, flexGrow: 1, minWidth: 0 }}><Outlet /></Container><Box component="nav" aria-label="手机主导航" className="mobile-navigation">{entries.map(([url, label, Icon]) => <NavLink key={url} to={url}><Icon aria-hidden="true"/><span>{label}</span></NavLink>)}</Box><AuthDialog /><VersionConflictDialog /></Box>;
}
