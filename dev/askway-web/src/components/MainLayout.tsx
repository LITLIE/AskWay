import { useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Chip,
  Container,
  IconButton,
  Menu,
  MenuItem,
  Tab,
  Tabs,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import ExploreIcon from '@mui/icons-material/Explore';
import CloudDoneIcon from '@mui/icons-material/CloudDone';
import CloudOffIcon from '@mui/icons-material/CloudOff';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import RuleIcon from '@mui/icons-material/Rule';
import { useAppContext } from '../state/AppContext';
import GlobalFeedback from './GlobalFeedback';
import AuthDialog from './AuthDialog';
import VersionConflictDialog from './VersionConflictDialog';

/**
 * MainLayout —— 全局布局壳（顶部导航 + 连接/会话状态 + 内容区）。
 */
export default function MainLayout() {
  const location = useLocation();
  const { backend, mapProvider, modelAvailable, user, openAuth, logout, busy } = useAppContext();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const currentTab = location.pathname.startsWith('/trips') ? '/trips' : '/plan';

  return (
    <Box className="flex flex-col" sx={{ minHeight: '100vh' }}>
      <AppBar position="static" color="primary" elevation={1}>
        <Toolbar variant="dense" sx={{ gap: { xs: 1, sm: 1.5 }, flexWrap: 'wrap', px: { xs: 2 }, py: { xs: 0.75, sm: 0 } }}>
          <ExploreIcon />
          <Typography variant="h6" component="div" sx={{ flexGrow: 0, mr: { sm: 1 }, whiteSpace: 'nowrap', fontSize: { xs: '1rem', sm: '1.25rem' } }}>
            问途 AskWay
          </Typography>
          <Tabs value={currentTab} textColor="inherit" indicatorColor="secondary" variant="fullWidth" aria-label="主导航" sx={{ minHeight: 40, order: { xs: 5, sm: 0 }, width: { xs: '100%', sm: 'auto' }, flexShrink: 0 }}>
            <Tab label="规划" value="/plan" component={NavLink} to="/plan" sx={{ minHeight: 40, py: 1 }} />
            <Tab label="我的行程" value="/trips" component={NavLink} to="/trips" sx={{ minHeight: 40, py: 1 }} />
          </Tabs>

          <Box sx={{ flexGrow: 1 }} />

          <Tooltip title={backend === 'up' ? '后端已连接' : '后端未连接'}>
            <Chip
              size="small"
              variant="outlined"
              sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.5)', display: { xs: 'none', md: 'inline-flex' } }}
              icon={backend === 'up' ? <CloudDoneIcon /> : <CloudOffIcon />}
              label={backend === 'up' ? `后端 · ${mapProvider}` : '后端断开'}
            />
          </Tooltip>
          <Tooltip title={modelAvailable ? '已接入大模型抽取' : '未接入大模型，使用规则引擎抽取（功能不受影响）'}>
            <Chip
              size="small"
              variant="outlined"
              sx={{ color: '#fff', borderColor: 'rgba(255,255,255,.5)', display: { xs: 'none', md: 'inline-flex' } }}
              icon={modelAvailable ? <SmartToyIcon /> : <RuleIcon />}
              label={modelAvailable ? '智能抽取' : '规则抽取'}
            />
          </Tooltip>

          {user ? (
            <>
              <IconButton aria-label="账号菜单" onClick={(e) => setAnchor(e.currentTarget)} size="small" sx={{ ml: 0.5 }}>
                <Avatar sx={{ width: 28, height: 28, bgcolor: 'secondary.main', color: 'text.primary', fontSize: 14 }}>
                  {user.nickname.slice(0, 1)}
                </Avatar>
              </IconButton>
              <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
                <MenuItem disabled>你好，{user.nickname}</MenuItem>
                <MenuItem
                  onClick={() => {
                    setAnchor(null);
                    logout();
                  }}
                >
                  退出登录
                </MenuItem>
              </Menu>
            </>
          ) : (
            <Button color="secondary" variant="contained" size="small" onClick={openAuth} sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
              登录 / 注册
            </Button>
          )}
        </Toolbar>
      </AppBar>

      {busy && (
        <Box role="status" aria-live="polite" sx={{ px: 2, py: 0.5, bgcolor: 'background.paper', borderBottom: '3px solid', borderColor: 'secondary.main' }}>
          <Typography variant="body2">正在处理，请稍候…</Typography>
        </Box>
      )}

      <GlobalFeedback />

      <Container maxWidth="xl" sx={{ flexGrow: 1, py: 2 }}>
        <Outlet />
      </Container>

      <AuthDialog />
      <VersionConflictDialog />
    </Box>
  );
}
