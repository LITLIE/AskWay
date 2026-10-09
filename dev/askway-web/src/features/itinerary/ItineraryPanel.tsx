import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AlertTitle,
  Autocomplete,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import HelpOutlineIcon from '@mui/icons-material/HelpOutline';
import SaveIcon from '@mui/icons-material/Save';
import CloudDownloadIcon from '@mui/icons-material/CloudDownload';
import UndoIcon from '@mui/icons-material/Undo';
import { useAppContext } from '../../state/AppContext';
import { tripSaveBlockReason } from '../../utils/tripSave';
import SummaryBar from './SummaryBar';
import Timeline from './Timeline';
import WhyDrawer from './WhyDrawer';
import ValidationNotice from './ValidationNotice';
import MapView from '../map/MapView';
import { buildPointsFromPlan, buildPointsFromTrip } from '../map/types';
import type { Attraction } from '../../api/types';

/**
 * ItineraryPanel —— 行程方案区：汇总 + 地图 + 时间轴 + 解释抽屉 + 保存/重算。
 *
 * 语义区分：
 *   - 「当前方案」= 本次规划生成/重算的 itinerary
 *   - 「已保存安排」= 最近一次成功保存的版本（savedTrip）
 *   - 「最新查询结果」= GET /api/trips/latest（跨端一致性基准）
 */
export default function ItineraryPanel() {
  const {
    token,
    condition,
    attractions,
    itinerary,
    lastChanges,
    canUndo,
    savedTrip,
    savedReceipt,
    planDirty,
    user,
    latestTrip,
    busy,
    generate,
    recompute,
    undoRecompute,
    persistTrip,
    loadLatest,
  } = useAppContext();

  const [whyOpen, setWhyOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tripTab, setTripTab] = useState<'saved' | 'latest'>('saved');
  const [replaceFrom, setReplaceFrom] = useState<{ id: string; name: string } | null>(null);
  const [replaceTo, setReplaceTo] = useState<Attraction | null>(null);
  useEffect(() => { setReplaceFrom(null); setReplaceTo(null); }, [token]);

  useEffect(() => {
    if (latestTrip) setTripTab('latest');
  }, [latestTrip]);

  const confirmed = condition?.preference.status === 'CONFIRMED';
  const saveBlockedReason = tripSaveBlockReason(itinerary);
  const estimated = itinerary?.validation.verdict === 'ESTIMATED' || Boolean(itinerary?.validation.uncertainties?.length) || Boolean(itinerary?.estimated) || Boolean(itinerary?.activities.some((a) => a.legSource === 'estimate'));

  const planPoints = useMemo(
    () => (itinerary ? buildPointsFromPlan(itinerary.activities, attractions, itinerary) : []),
    [itinerary, attractions]
  );

  /** 保存（带乐观锁）；冲突时由 context 置 versionConflict，弹窗让用户选择。
   *  基准版本 = 客户端「已知的最新版本」：刷新后使用最新查询结果。 */
  const handleSave = async () => {
    await persistTrip(latestTrip?.version.versionNo ?? savedTrip?.version.versionNo);
  };

  const shownTrip = tripTab === 'saved' ? savedTrip : latestTrip;
  const shownPoints = useMemo(() => (shownTrip ? buildPointsFromTrip(shownTrip.activities, shownTrip) : []), [shownTrip]);
  const replacements = attractions.filter((spot) => !itinerary?.activities.some((activity) => activity.attractionId === spot.attractionId));
  const replaceSpot = async () => {
    if (!replaceFrom || !replaceTo || busy) return;
    const changed = await recompute({ replace: { fromAttractionId: replaceFrom.id, toAttractionId: replaceTo.attractionId } });
    if (changed) { setReplaceFrom(null); setReplaceTo(null); }
  };

  return (
    <Paper variant="outlined" sx={{ p: { xs: 1.5, md: 2.5 } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          ③ 当前行程
        </Typography>
        {itinerary && (
          <>
            <Chip
              size="small"
              color={
                itinerary.status === 'OK'
                  ? estimated ? 'warning' : 'success'
                  : itinerary.status === 'NO_FEASIBLE'
                    ? 'error'
                    : 'warning'
              }
              label={
                itinerary.status === 'OK'
                  ? estimated ? '估算可行' : '已知约束通过'
                  : itinerary.status === 'NO_FEASIBLE'
                    ? '无可行方案'
                    : itinerary.status === 'TIMEOUT_WITH_CANDIDATE'
                      ? '已返回候选（未收敛）'
                      : '求解超时'
              }
            />
            {estimated && <Chip size="small" color="warning" variant="outlined" label="含估算数据" />}
          </>
        )}
        <Box sx={{ flexGrow: 1 }} />
        <Button
          variant={itinerary ? 'outlined' : 'contained'}
          startIcon={busy ? <CircularProgress size={16} /> : <AutoAwesomeIcon />}
          disabled={!token || !confirmed || busy}
          onClick={() => void generate()}
        >
          {itinerary ? '重新生成' : '生成行程'}
        </Button>
        {itinerary && (
          <>
            <Button startIcon={<HelpOutlineIcon />} onClick={() => setWhyOpen(true)}>
              为什么选它
            </Button>
            <Button variant="contained" color="secondary" startIcon={<SaveIcon />} disabled={!token || !confirmed || busy || !itinerary.validation.passed || itinerary.activities.length === 0 || Boolean(saveBlockedReason)} onClick={() => void handleSave()}>
              保存为新版本
            </Button>
            {canUndo && <Button startIcon={<UndoIcon />} disabled={busy || !confirmed} onClick={() => void undoRecompute()}>撤销上次调整</Button>}
          </>
        )}
        {!itinerary && <Button startIcon={<CloudDownloadIcon />} disabled={!token || busy} onClick={() => void loadLatest()}>
          读取最新查询结果
        </Button>}
      </Box>

      {!token && (
        <Alert severity="info" sx={{ mt: 2 }}>
          登录后即可生成与保存行程。
        </Alert>
      )}
      {token && !confirmed && (
        <Alert severity="info" sx={{ mt: 2 }}>
          请先在「出行条件」中补齐必填信息、核对暂定值并确认，再生成行程。
        </Alert>
      )}

      {lastChanges && (
        <Box component="details" sx={{ mt: 1, fontSize: 14 }}>
          <Box component="summary" sx={{ cursor: 'pointer' }}>本次调整 · {lastChanges.length} 项变化{canUndo ? ' · 可撤销' : ''}</Box>
          <Stack spacing={0.5}>
            {lastChanges.map((c, i) => (
              <Typography key={i} variant="body2">
                • {c}
              </Typography>
            ))}
          </Stack>
        </Box>
      )}

      {itinerary && (
        <>
          {saveBlockedReason && <Alert severity="info" sx={{ mt: 2 }}>{saveBlockedReason}</Alert>}
          <ValidationNotice validation={itinerary.validation} warnings={itinerary.warnings} title={estimated ? '估算方案' : '出行核对'} />

          {itinerary.adjustments.length > 0 && !itinerary.validation.passed && (
            <Alert severity="info" sx={{ mt: 2 }}>
              <AlertTitle>调整建议（当前条件无解，可参考以下方向）</AlertTitle>
              <Stack spacing={0.5}>
                {itinerary.adjustments.map((a, i) => (
                  <Typography key={i} variant="body2">
                    • {a}
                  </Typography>
                ))}
              </Stack>
            </Alert>
          )}

          <Box sx={{ mt: 2 }}>
            <SummaryBar summary={itinerary.summary} estimated={estimated} />
          </Box>

          <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.05fr) minmax(0, 1fr)' }, gap: 2.5, alignItems: 'start' }}>
          <Box sx={{ minWidth: 0, position: { lg: 'sticky' }, top: 16 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              {itinerary.origin?.name ?? '起点'} → {itinerary.destination?.name ?? '终点'} · 路线地图
            </Typography>
            <MapView points={planPoints} height={440} selectedId={selectedId} onSelect={setSelectedId} />
          </Box>
          <Box sx={{ minWidth: 0, maxHeight: { lg: 590 }, overflowY: { lg: 'auto' }, pr: { lg: 0.75 } }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            完整时间轴与分段导航
          </Typography>
          <Timeline
            activities={itinerary.activities}
            origin={itinerary.origin}
            destination={itinerary.destination}
            legs={itinerary.legs}
            routeComplete={itinerary.routeComplete}
            timeZone={itinerary.timeZone}
            actionable={Boolean(token) && confirmed && !busy}
            selectedId={selectedId}
            onSelect={setSelectedId}
            mustVisit={condition?.preference.mustVisit}
            onRemove={(id) => {
              void recompute({ addAvoid: [id], removeMust: [id] });
            }}
            onMakeMust={(id) => {
              void recompute({ addMust: [id] });
            }}
            onReplace={(id, name) => { setReplaceFrom({ id, name }); setReplaceTo(null); }}
          />
          </Box></Box>
          <Alert severity="info" sx={{ mt: 2 }}>保存景点、顺序和出行选择；在线路线会重新查询，耗时和费用可能变化。出发前请核对最新交通。</Alert>
        </>
      )}

      {savedReceipt && !planDirty && <Alert severity="success" sx={{ mt: 2 }}>
        <AlertTitle>已保存 V{savedReceipt.versionNo} · 在手机继续</AlertTitle>
        在 Android 问途中连接与此网页相同的服务，登录同一账号{user?.account ? `「${user.account}」` : ''}，打开「我的行程」并刷新，核对版本 V{savedReceipt.versionNo}。
        <Typography variant="body2" sx={{ mt: 0.75 }}>网页若运行在本机，手机需与电脑连接同一局域网，并使用电脑的局域网服务地址；手机上的 localhost 指向手机自身。</Typography>
        <Typography variant="caption">已保存版本是执行基准；在线交通查询仅供当次核对，不会自动替换已保存选择。</Typography>
      </Alert>}

      {(savedTrip || latestTrip) && (
        <Box component="details" sx={{ mt: 2 }}><Box component="summary" sx={{ cursor: 'pointer', fontWeight: 600 }}>查看已保存版本与最新查询</Box>
          <Divider sx={{ my: 2 }} />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', minWidth: 0 }}>
            <Typography variant="subtitle2">版本查看</Typography>
            <Tabs variant="scrollable" scrollButtons="auto" value={tripTab} onChange={(_e, v: 'saved' | 'latest') => setTripTab(v)} sx={{ minHeight: 32, maxWidth: '100%' }}>
              <Tab label={`已保存安排${savedTrip ? `（V${savedTrip.version.versionNo}）` : ''}`} value="saved" sx={{ minHeight: 32 }} />
              <Tab label={`最新查询结果${latestTrip ? `（V${latestTrip.version.versionNo}）` : ''}`} value="latest" sx={{ minHeight: 32 }} />
            </Tabs>
          </Box>
          {shownTrip ? (
            <Box sx={{ mt: 1 }}>
              <Typography variant="caption" color="text.secondary">
                共 {shownTrip.activities.length} 个行程点 · 创建于 {new Date(shownTrip.version.createdAt).toLocaleString('zh-CN')}
              </Typography>
              <Box sx={{ mt: 1 }}>
                <MapView points={shownPoints} height={260} />
              </Box>
              <Box component="details" sx={{ mt: 1.5 }}><Box component="summary" sx={{ cursor: 'pointer' }}>查看已保存的完整安排与核实提示</Box>
                <Typography variant="body2">已保存 V{shownTrip.version.versionNo} 是执行基准；到「我的行程」查看当次在线交通，不会自动替换保存版本。</Typography>
                <ValidationNotice validation={shownTrip.validation} warnings={shownTrip.warnings} />
                <Timeline selectionOnly={shownTrip.version.summary.routeSnapshotKind === 'SELECTION_ONLY'} activities={shownTrip.activities} origin={shownTrip.origin} destination={shownTrip.destination} legs={shownTrip.legs} routeComplete={shownTrip.routeComplete} timeZone={shownTrip.timeZone ?? (shownTrip.version.summary.timeZone === 'Asia/Shanghai' ? 'Asia/Shanghai' : undefined)} historical={!shownTrip.timeZone && shownTrip.version.summary.timeZone !== 'Asia/Shanghai'} />
              </Box>
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              暂无对应版本。
            </Typography>
          )}
        </Box>
      )}

      <WhyDrawer
        open={whyOpen}
        onClose={() => setWhyOpen(false)}
        explanations={itinerary?.explanations ?? []}
        warnings={itinerary?.warnings ?? []}
        adjustments={itinerary?.adjustments ?? []}
        validation={itinerary?.validation ?? null}
      />
      <Dialog open={replaceFrom !== null} onClose={() => { if (!busy) setReplaceFrom(null); }} fullWidth maxWidth="sm">
        <DialogTitle>替换「{replaceFrom?.name}」</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>选择一个新景点，系统会一次完成移出与加入，并重新检查完整路线。</Typography>
          <Autocomplete options={replacements} value={replaceTo} disabled={busy} getOptionLabel={(option) => option.name} isOptionEqualToValue={(a, b) => a.attractionId === b.attractionId} onChange={(_event, value) => setReplaceTo(value)} renderInput={(params) => <TextField {...params} label="替换为" placeholder="选择景点" />} noOptionsText="没有可替换的景点" />
          {replaceTo && <Typography variant="caption" color="warning.dark" sx={{ display: 'block', mt: 1 }}>开放：{replaceTo.openInfo?.text || '待核实'} · 门票：{replaceTo.feeInfo?.state === 'KNOWN' ? `${replaceTo.feeInfo.amount} 元` : '待核实'}</Typography>}
        </DialogContent>
        <DialogActions><Button disabled={busy} onClick={() => setReplaceFrom(null)}>取消</Button><Button variant="contained" disabled={!replaceTo || busy} onClick={() => void replaceSpot()}>替换并重算</Button></DialogActions>
      </Dialog>

    </Paper>
  );
}
