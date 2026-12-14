import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SendIcon from '@mui/icons-material/Send';
import SmartToyIcon from '@mui/icons-material/SmartToy';
import PersonIcon from '@mui/icons-material/Person';
import { useAppContext } from '../../state/AppContext';
import type { ChatMessage } from '../../api/types';

/** 演示用快捷输入。 */
const QUICK_PROMPTS = [
  '我想周六上午9点从海滨泳场出发去野狸岛，玩6个小时，必须去珠海渔女和珠海大剧院，步行不超过6000米，预算100元每人，2个人',
  '步行上限改成 3000 米',
  '把圆明新园加进必去',
];

/** 单条气泡。 */
function Bubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';
  const bg = msg.tone === 'conflict' ? 'action.selected' : isUser ? 'primary.main' : 'action.hover';
  const color = isUser ? 'primary.contrastText' : 'text.primary';

  return (
    <Box sx={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start', gap: 1, mb: 1.25 }}>
      {!isUser && (
        <Box sx={{ mt: 0.5, color: 'primary.main' }}>
          <SmartToyIcon fontSize="small" />
        </Box>
      )}
      <Paper
        elevation={0}
        sx={{
          px: 1.5,
          py: 1,
          bgcolor: bg,
          color,
          maxWidth: '82%',
          border: msg.tone === 'conflict' ? '1px solid' : 'none',
          borderColor: 'warning.main',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        <Typography variant="body2">{msg.text}</Typography>
      </Paper>
      {isUser && (
        <Box sx={{ mt: 0.5, color: 'primary.main' }}>
          <PersonIcon fontSize="small" />
        </Box>
      )}
    </Box>
  );
}

/**
 * DialogPanel —— 左侧对话流：自然语言输入 → 抽取条件 → 回显与追问。
 */
export default function DialogPanel() {
  const { token, user, condition, messages, messagesHaveEarlier, loadingEarlierMessages, loadEarlierMessages, sendMessage, cancelDialog, refreshCondition, busy, sending, openAuth } = useAppContext();
  const [text, setText] = useState('');
  const inputOwner=useRef<string|null>(null);
  const [readyScope,setReadyScope]=useState('');
  const inputScope=(token??'')+':'+(user?.userId??'')+':'+(condition?.preference.prefId??'');
  const storageKey='askway.planning.input.'+(user?.userId??'guest');
  const updateText=(value:string)=>{setText(value);if(user&&inputOwner.current===user.userId){try{sessionStorage.setItem(storageKey,value)}catch{}}};
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const preservedScrollOffset = useRef<number | null>(null);
  const composing = useRef(false);
  const submitted = useRef(false);
  const currentToken = useRef(token);
  currentToken.current = token;

  useEffect(() => {
    inputOwner.current=user?.userId??null;
    let saved='';try{if(user)saved=sessionStorage.getItem(storageKey)??''}catch{}
    setText(saved);
    composing.current = false;
    submitted.current = false;
    setReadyScope(inputScope);
  }, [token,user?.userId,storageKey,inputScope]);

  useEffect(() => {
    const list=bottomRef.current?.parentElement;
    if (!list) return;
    if (preservedScrollOffset.current !== null) {
      list.scrollTop = list.scrollHeight - preservedScrollOffset.current;
      preservedScrollOffset.current = null;
      return;
    }
    list.scrollTo({top:list.scrollHeight,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }, [messages.length, sending]);

  const loadEarlier = () => {
    const list = bottomRef.current?.parentElement;
    if (list) preservedScrollOffset.current = list.scrollHeight - list.scrollTop;
    void loadEarlierMessages();
  };

  const disabled = useMemo(() => !token || busy, [token, busy]);

  const submit = async () => {
    const value = text.trim();
    if (!value || disabled || submitted.current || composing.current) return;
    const requestToken = token;
    submitted.current = true;
    try {
      const success = await sendMessage(value);
      if(success&&requestToken===currentToken.current){try{if(sessionStorage.getItem(storageKey)?.trim()===value)sessionStorage.removeItem(storageKey)}catch{}setText(draft=>draft.trim()===value?'':draft);}
    } finally {
      if (requestToken === currentToken.current) submitted.current = false;
    }
  };

  return (
    <Paper variant="outlined" sx={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <Box sx={{ px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider', display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
        <Box sx={{ flex: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          ① 说说你的出行想法
        </Typography>
        <Typography variant="caption" color="text.secondary">
          自然语言描述，助手会自动抽取并回填右侧条件卡片
        </Typography>
        </Box>
        <Button size="small" sx={{ flexShrink: 0 }} disabled={!token || busy} onClick={() => void refreshCondition()}>刷新条件</Button>
      </Box>

      {!token && (
        <Box sx={{ p: 2 }}>
          <Alert
            severity="info"
            action={
              <Button color="inherit" size="small" onClick={openAuth}>
                去登录
              </Button>
            }
          >
            登录后即可开始规划。
          </Alert>
        </Box>
      )}

      <Box sx={{ flexGrow: 1, minHeight: 0, overflowY: 'auto', p: 2 }}>
        {messagesHaveEarlier && <Box sx={{ display: 'flex', justifyContent: 'center', mb: 1.5 }}>
          <Button size="small" disabled={busy || loadingEarlierMessages} onClick={loadEarlier}>
            {loadingEarlierMessages ? '正在加载…' : '加载更早的对话'}
          </Button>
        </Box>}
        {messages.length === 0 ? (
          <Box sx={{ color: 'text.secondary', textAlign: 'center', mt: 4 }}>
            <SmartToyIcon sx={{ fontSize: 44, opacity: 0.4 }} />
            <Typography variant="body2" sx={{ mt: 1 }}>
              试着这样说：「周六上午从海滨泳场出发去野狸岛，玩半天，想去珠海渔女」
            </Typography>
          </Box>
        ) : (
          messages.map((m) => <Bubble key={m.id} msg={m} />)
        )}
        {sending && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.25 }}>
            <Box sx={{ mt: 0.5, color: 'primary.main' }}>
              <SmartToyIcon fontSize="small" />
            </Box>
            <Paper
              elevation={0}
              sx={{ px: 1.5, py: 1, bgcolor: 'grey.100', maxWidth: '82%', display: 'flex', alignItems: 'center', gap: 1 }}
            >
              <CircularProgress size={14} />
              <Typography variant="body2" color="text.secondary">
                正在理解你的需求…
              </Typography>
              <Button size="small" onClick={cancelDialog}>停止等待</Button>
            </Paper>
          </Box>
        )}
        <div ref={bottomRef} />
      </Box>

      <Divider />
      <Box sx={{ p: 1.5, flexShrink: 0 }}>
        <Stack direction="row" spacing={0.75} sx={{ mb: 1, flexWrap: 'wrap', gap: 0.75 }}>
          {QUICK_PROMPTS.map((p) => (
            <Chip
              key={p}
              size="small"
              label={p.length > 16 ? `${p.slice(0, 16)}…` : p}
              onClick={() => updateText(p)}
              disabled={disabled || !user || !condition || readyScope!==inputScope}
            />
          ))}
        </Stack>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <TextField
            value={text}
            onChange={(e) => updateText(e.target.value)}
            placeholder="例如：周六上午9点从海滨泳场出发去野狸岛，玩6小时，2个人"
            size="small"
            fullWidth
            multiline
            maxRows={4}
            disabled={disabled}
            inputProps={{ 'aria-label': '出行想法' }}
            onCompositionStart={() => { composing.current = true; }}
            onCompositionEnd={() => { composing.current = false; }}
            onKeyDown={(e) => {
              if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void submit();
              }
            }}
          />
          <IconButton color="primary" aria-label="发送出行想法" onClick={() => void submit()} disabled={disabled || !user || !condition || readyScope!==inputScope || text.trim() === ''}>
            <SendIcon />
          </IconButton>
        </Box>
        <Typography variant="caption" color="text.secondary">Enter 发送，Shift + Enter 换行；发送失败会保留输入。</Typography>
      </Box>
    </Paper>
  );
}
