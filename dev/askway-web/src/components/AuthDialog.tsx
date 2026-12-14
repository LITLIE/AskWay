import { useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormHelperText,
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
  const { authOpen, closeAuth, doLogin, doRegister, busy, error, clearError } = useAppContext();
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [account, setAccount] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const weakPasswords = new Set([
    'password', 'password1', 'qwertyuiop', '12345678', '123456789', '1234567890',
    '87654321', 'abcdefgh', 'abcdefghi', 'letmein', 'iloveyou', 'admin123', 'welcome123',
  ]);

  /** 快捷演示账号。 */
  const useDemo = () => {
    setAccount('demo_traveller');
    setPassword('pass1234');
  };

  const submit = async () => {
    setSubmitted(true);
    clearError();
    if (!valid) return;
    if (tab === 'login') {
      await doLogin(account.trim(), password);
    } else {
      await doRegister(account.trim(), password, nickname.trim());
    }
  };

  const accountError = account.length > 0 && (account.trim().length < 3 || account.trim().length > 64)
    ? '账号需为 3–64 个字符' : undefined;
  const nicknameError = tab === 'register' && nickname.length > 0 && nickname.trim().length > 32
    ? '昵称不超过 32 个字符' : undefined;
  const repeatedPassword = password.length > 0 && /^(.)\1+$/su.test(password);
  const normalizedPassword = password.toLowerCase();
  const passwordError = password.length > 0 && (password.length < (tab === 'register' ? 8 : 6) || password.length > 128)
    ? `密码需为 ${tab === 'register' ? '8–128' : '6–128'} 个字符`
    : tab === 'register' && password.length > 0 && (
      password.trim().length === 0 || repeatedPassword || weakPasswords.has(normalizedPassword)
    ) ? '请设置不易猜测且非重复字符的密码' : undefined;
  const accountHelper = submitted || account.length > 0
    ? accountError || (account.trim().length === 0 ? '请输入账号' : undefined) : undefined;
  const passwordHelper = submitted || password.length > 0
    ? passwordError || (password.length === 0 ? '请输入密码' : undefined) : undefined;
  const nicknameHelper = submitted || nickname.length > 0
    ? nicknameError || (nickname.trim().length === 0 ? '请输入昵称' : undefined) : undefined;
  const valid = !accountError && !passwordError && account.trim().length >= 3 && password.length >= (tab === 'register' ? 8 : 6)
    && (tab === 'login' || (!nicknameError && nickname.trim().length > 0));

  return (
    <Dialog open={authOpen} onClose={closeAuth} maxWidth="xs" fullWidth>
      <DialogTitle>登录 / 注册</DialogTitle>
      <DialogContent>
        <Tabs value={tab} onChange={(_e, v: 'login' | 'register') => { setTab(v); setSubmitted(false); clearError(); }} sx={{ mb: 2 }}>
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
          inputProps={{ maxLength: 64 }}
          error={Boolean(accountHelper)}
          helperText={accountHelper}
        />
        <TextField
          label={tab === 'register' ? '密码（≥ 8 位）' : '密码（≥ 6 位）'}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          fullWidth
          size="small"
          margin="dense"
          autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
          inputProps={{ maxLength: 128 }}
          error={Boolean(passwordHelper)}
          helperText={passwordHelper}
        />
        {tab === 'register' && (
          <TextField
            label="昵称"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            fullWidth
            size="small"
            margin="dense"
            inputProps={{ maxLength: 32 }}
            error={Boolean(nicknameHelper)}
            helperText={nicknameHelper}
          />
        )}

        {error && <FormHelperText error sx={{ mt: 1 }}>{error}</FormHelperText>}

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
        <Button variant="contained" disabled={busy} onClick={() => void submit()}>
          {busy ? '提交中…' : tab === 'login' ? '登录' : '注册并登录'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
