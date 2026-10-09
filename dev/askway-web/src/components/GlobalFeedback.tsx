import { Alert, AlertTitle, Box, Snackbar } from '@mui/material';
import { useAppContext } from '../state/AppContext';

/**
 * GlobalFeedback —— 全局错误 / 提示反馈 + 后端离线横幅。
 *
 * - 后端不可达：顶部常驻可读提示（不是白屏）
 * - 业务错误：Snackbar（中文可读，来自统一错误映射）
 * - 成功提示：Snackbar
 */
export default function GlobalFeedback() {
  const { backend, error, notice, noticeSeverity, clearError, clearNotice, bootstrap } = useAppContext();

  return (
    <>
      {backend === 'down' && (
        <Box sx={{ px: 2, pt: 1 }}>
          <Alert
            severity="warning"
            action={
              <Box
                component="button"
                onClick={() => void bootstrap()}
                sx={{
                  border: '1px solid currentColor',
                  background: 'transparent',
                  color: 'inherit',
                  borderRadius: 1,
                  px: 1.5,
                  py: 0.5,
                  cursor: 'pointer',
                }}
              >
                重试连接
              </Box>
            }
          >
            <AlertTitle>后端服务未连接</AlertTitle>
            无法连接后端（默认 http://localhost:3000）。请先启动 <code>askway-server</code>（<code>npm run dev</code>），
            然后点击「重试连接」。
          </Alert>
        </Box>
      )}

      <Snackbar
        open={Boolean(error)}
        autoHideDuration={6000}
        onClose={clearError}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity="error" variant="filled" onClose={clearError} sx={{ maxWidth: 640 }}>
          {error}
        </Alert>
      </Snackbar>

      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={3500}
        onClose={clearNotice}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert severity={noticeSeverity} variant="filled" onClose={clearNotice}>
          {notice}
        </Alert>
      </Snackbar>
    </>
  );
}
