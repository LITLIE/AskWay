import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { useAppContext } from '../state/AppContext';
import { tripSaveBlockReason } from '../utils/tripSave';

/** 两个保存入口共用同一个冲突反馈，避免在行程列表页静默失败。 */
export default function VersionConflictDialog() {
  const { versionConflict, clearVersionConflict, latestTrip, savedTrip, itinerary, loadLatest, persistTrip, busy } = useAppContext();
  const saveBlockedReason = tripSaveBlockReason(itinerary);
  return (
    <Dialog open={versionConflict} onClose={clearVersionConflict} maxWidth="xs" fullWidth>
      <DialogTitle>行程版本冲突</DialogTitle>
      <DialogContent>
        <Typography variant="body2">
          服务端已有更新的版本，你本次基于的版本（V{latestTrip?.version.versionNo ?? savedTrip?.version.versionNo ?? '未知'}）已过期。
          请先刷新查看最新版本，或明确选择将当前方案另存为新版本。
        </Typography>
        {saveBlockedReason && <Alert severity="info" sx={{ mt: 1 }}>{saveBlockedReason}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={() => { clearVersionConflict(); void loadLatest(); }}>
          刷新查看最新
        </Button>
        <Button disabled={busy || Boolean(saveBlockedReason)} color="secondary" variant="contained" onClick={() => { clearVersionConflict(); void persistTrip(undefined); }}>
          仍以新版本保存
        </Button>
      </DialogActions>
    </Dialog>
  );
}
