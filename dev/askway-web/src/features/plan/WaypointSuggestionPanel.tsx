import { Alert, Box, Button, Chip, CircularProgress, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { useAppContext } from '../../state/AppContext';
import type { WaypointSuggestionReason } from '../../api/types';
import { isWaypointMode, WAYPOINT_MODE_DESCRIPTIONS, WAYPOINT_MODE_LABELS } from './waypoint-suggestion-state';

const controls = { minHeight: 48, minWidth: 48 };
const reasonLabels: Record<WaypointSuggestionReason, string> = {
  LIMIT_REACHED: '已达到5个途经点上限，可在路线点编辑器移除已确认途经点后重新生成。',
  NO_CANDIDATE: '当前区间没有合适的自有地点候选。',
  CONSTRAINT_CONFLICT: '候选未通过当前时间、预算、必去或路线约束。',
  TIMEOUT: '本次建议查询超时，部分候选试排未完成。',
};
const deltaLabel = (minutes: number) => minutes < 0 ? `预计总时长减少 ${Math.abs(minutes)} 分钟` : minutes > 0 ? `预计总时长增加 ${minutes} 分钟` : '预计总时长不变';

/** Recommendations have no main-map projection until the traveler explicitly requests a comparison. */
export default function WaypointSuggestionPanel() {
  const { token, condition, itinerary, waypointSuggestions, busy, planNeedsRegeneration, adoptionUncertain, undoUncertain, saveUncertain,
    adoptingAdjustment, adjustmentPreview, queryWaypointSuggestions, previewWaypointSuggestion, ignoreWaypointSuggestions, removeWaypointSuggestion } = useAppContext();
  const mode = condition?.preference.waypointMode === undefined ? 'MANUAL' : condition.preference.waypointMode;
  const state = waypointSuggestions ?? { status: 'IDLE', result: null, error: null };
  const result = state.result, loading = state.status === 'LOADING';
  const uncertain = adoptionUncertain || undoUncertain || saveUncertain;
  const eligible = Boolean(token && condition?.preference.status === 'CONFIRMED' && itinerary?.planReceipt && itinerary.validation.passed && !planNeedsRegeneration);
  const locked = Boolean(adoptionUncertain || adoptingAdjustment);
  const anchorName = (id: string) => itinerary?.routeStops?.find(stop => stop.stopId === id)?.name ?? '已确认路线点';
  return <Paper component="section" aria-label="途经点建议" variant="outlined" sx={{ p: { xs: 1.5, md: 2.5 }, minWidth: 0 }}>
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>途经点建议</Typography>
      <Chip size="small" variant="outlined" label={isWaypointMode(mode) ? WAYPOINT_MODE_LABELS[mode] : '未知途经模式'} />
      <Box sx={{ flexGrow: 1 }} />
      {isWaypointMode(mode) && mode !== 'MANUAL' && <Button sx={controls} variant="outlined" disabled={!eligible || busy || loading || uncertain || Boolean(adjustmentPreview)}
        aria-busy={loading} startIcon={loading ? <CircularProgress size={16} /> : undefined} onClick={() => void queryWaypointSuggestions()}>{loading ? '正在查看建议…' : '查看建议'}</Button>}
      {(loading || result) && <Button sx={controls} color="warning" disabled={locked} onClick={ignoreWaypointSuggestions}>全部忽略</Button>}
    </Stack>
    <Typography variant="body2" color="text.secondary" sx={{ mt: 1, overflowWrap: 'anywhere' }}>
      {isWaypointMode(mode) ? WAYPOINT_MODE_DESCRIPTIONS[mode] : '未知途经模式，请升级客户端后核对条件。'}
      {' '}在出行条件的“设置路线点”中选择模式、编辑已确认点或设置停留。
    </Typography>
    {loading && !result?.items.length && <Box aria-hidden="true" sx={{ mt: 1.5 }}>
      <Skeleton animation={false} height={32} /><Skeleton animation={false} height={24} /><Skeleton animation={false} height={24} />
    </Box>}
    {mode === 'MANUAL' ? <Alert severity="info" sx={{ mt: 1.5 }}>手动模式按你的路线点顺序出行；选择自动建议或混合并确认、生成路线后，可在这里查看建议。</Alert> : !eligible && <Alert severity="info" sx={{ mt: 1.5 }}>先核对并确认有坐标的起终点和路线条件，生成通过校验的当前方案，再查看建议。</Alert>}
    {state.status === 'DISMISSED' && <Alert severity="info" sx={{ mt: 1.5 }}>本次未接受建议已忽略，当前路线与条件保持原值。再次点击“查看建议”才会重新读取。</Alert>}
    {state.error && <Alert severity="warning" sx={{ mt: 1.5 }}>{state.error}</Alert>}
    {locked && <Alert severity="warning" sx={{ mt: 1.5 }}>{adoptingAdjustment ? '正在采用调整，请等待服务端结果。' : '采用结果待确认，请在比较页重试同一次采用并同步。'}</Alert>}
    {result && <Stack spacing={1.5} sx={{ mt: 1.5 }}>
      {!result.items.length && <Alert severity="info">暂无可采用的途经建议。当前方案仍可继续使用与保存。</Alert>}
      {result.reasons.map(reason => <Alert key={reason} severity={reason === 'TIMEOUT' ? 'warning' : 'info'}>{reasonLabels[reason]}</Alert>)}
      {!result.complete && <Typography variant="body2" color="text.secondary">本次有界查询未完成全部候选试排；这里显示已经通过校验的独立建议。</Typography>}
      {result.items.map(item => <Box key={item.suggestionId} data-waypoint-suggestion={item.suggestionId} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, p: 1.5, minWidth: 0 }}>
        <Stack spacing={1}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}><Typography variant="subtitle2" sx={{ overflowWrap: 'anywhere' }}>{item.stop.name}</Typography><Chip size="small" label="自有地点 · 尚未采用" variant="outlined" /></Stack>
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>插入区间：{anchorName(item.afterStopId)} → {anchorName(item.beforeStopId)}</Typography>
          <Typography variant="body2">理由：{item.reason}</Typography>
          <Typography variant="body2">{deltaLabel(item.deltaMinutes)}（完整方案试排）</Typography>
          {item.estimated && <Typography variant="body2" color="text.secondary">含估算信息，出发前需核实交通与资料。</Typography>}
          {item.warnings.map((warning, i) => <Typography key={i} variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{warning}</Typography>)}
          <Typography variant="body2" color="text.secondary">默认仅经过、停留0分钟；采用后成为普通路线点。请逐项查看，多个建议合在一起仍需重新校验。</Typography>
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
            <Button sx={controls} variant="contained" disabled={!eligible || busy || uncertain || Boolean(adjustmentPreview)} onClick={() => void previewWaypointSuggestion(item.suggestionId)}>查看调整</Button>
            <Button sx={controls} color="warning" disabled={locked} onClick={() => removeWaypointSuggestion(item.suggestionId)}>移除建议</Button>
          </Stack>
        </Stack>
      </Box>)}
    </Stack>}
  </Paper>;
}
