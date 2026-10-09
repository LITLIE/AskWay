import { useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { useAppContext } from '../state/AppContext';

/**
 * AuthDialog —— 登录 / 注册对话框。
 * 账号密码走 `POST /api/auth/{login,register}`，成功后 token 由 AppContext 落地。
 */
export default function AuthDialog() {
  const { authOpen, closeAuth, doLogin, doRegister, busy } = useAppContext();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');

  /** 快捷演示账号。 */
  const useDemo = () => {
    setAccount('demo_traveller');
    setPassword('pass1234');
  };

  const submit = async () => {
    if (tab === 'login') {
      await doLogin(account.trim(), password);
    } else {
      await doRegister(account.trim(), password, nickname.trim() || account.trim());
    }
  };

  const valid = account.trim().length >= 3 && password.length >= 6 && (tab === 'login' || nickname.trim().length > 0);

  return (
    <Dialog open={authOpen} onClose={closeAuth} maxWidth="xs" fullWidth>
      <DialogTitle>登录 / 注册</DialogTitle>
      <DialogContent>
        <Tabs value={tab} onChange={(_e, v: 'login' | 'register') => setTab(v)} sx={{ mb: 2 }}>
          <Tab label="登录" value="login" />
          <Tab label="注册" value="register" />
        </Tabs>

        <TextField
          label="账号"
          value={account}
          onChange={(e) => setAccount(e.target.value)}
          fullWidth
          size="small"
          margin="dense"
          autoComplete="username"
        />
        <TextField
          label="密码（≥ 6 位）"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          fullWidth
          size="small"
          margin="dense"
          autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
        />
        {tab === 'register' && (
          <TextField
            label="昵称"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            fullWidth
            size="small"
            margin="dense"
          />
        )}

        <Box sx={{ mt: 1.5 }}>
          <Typography variant="caption" color="text.secondary">
            首次体验可点「填入演示账号」，注册后即可完整走通规划流程。
          </Typography>
          <Button size="small" onClick={useDemo} sx={{ ml: 1 }}>
            填入演示账号
          </Button>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={closeAuth}>取消</Button>
        <Button variant="contained" disabled={!valid || busy} onClick={() => void submit()}>
          {tab === 'login' ? '登录' : '注册并登录'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
