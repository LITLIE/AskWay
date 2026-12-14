import { Alert, AlertTitle, Box, Snackbar } from '@mui/material';
import { useAppContext } from '../state/AppContext';

/**
 * GlobalFeedback —— 全局错误 / 提示反馈 + 后端离线横幅。
 *
 * - 后端不可达：顶部常驻显示连接状态与重试入口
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
            <AlertTitle>服务暂未连接</AlertTitle>
            请确认服务电脑已启动，并与当前设备处于同一局域网。可到“我的”检查服务连接，
            然后点击「重试连接」。
          </Alert>
        </Box>
      )}

      <Snackbar
        open={Boolean(error)}
        autoHideDuration={6000}
        onClose={clearError}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 'calc(84px + env(safe-area-inset-bottom, 0px))', md: 24 } }}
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
        sx={{ bottom: { xs: 'calc(148px + env(safe-area-inset-bottom, 0px))', md: 24 }, right: { xs: 8, md: 24 } }}
      >
        <Alert severity={noticeSeverity} variant="filled" onClose={clearNotice}>
          {notice}
        </Alert>
      </Snackbar>
    </>
  );
}
