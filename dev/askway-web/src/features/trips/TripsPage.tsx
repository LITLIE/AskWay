import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Grid,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import RefreshIcon from '@mui/icons-material/Refresh';
import CloudDownloadIcon from '@mui/icons-material/CloudDownload';
import { useAppContext } from '../../state/AppContext';
import Timeline from '../itinerary/Timeline';
import ValidationNotice from '../itinerary/ValidationNotice';
import SummaryBar from '../itinerary/SummaryBar';
import MapView from '../map/MapView';
import { buildPointsFromTrip } from '../map/types';
import type { HoveredRouteStep } from '../map/types';
import type { TripDetail } from '../../api/types';

/** 把 TripVersion.summary 转成可读片段。 */
function summaryLine(summary: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof summary.totalMinutes === 'number') parts.push(`时长 ${summary.totalMinutes} 分`);
  if (typeof summary.totalFee === 'number') parts.push(`${summary.feeComplete === false ? '已计入的估计费用' : '记录费用'} ¥${summary.totalFee}`);
  if (typeof summary.walkMeters === 'number') {
    const incomplete = summary.walkComplete === false || (summary.walkComplete !== true && Array.isArray(summary.travelModes) && summary.travelModes.includes('BUS'));
    parts.push(incomplete ? `已知步行 ${summary.walkMeters} 米（接驳待查询）` : `步行 ${summary.walkMeters} 米`);
  }
  if (typeof summary.spotCount === 'number') parts.push(`${summary.spotCount} 个景点`);
  return parts.join(' · ') || '（无汇总）';
}

/**
 * TripsPage —— 我的行程：版本列表 + 详情 + 保存新版本。
 *
 * 语义区分：「最新查询结果」（GET latest）与「历史版本」（点击列表项按版本读取）。
 */
export default function TripsPage() {
  const { token, versions, versionsError, versionsLoading, latestLoading, latestTrip, loadVersions, loadLatest, loadTripById, openAuth } =
    useAppContext();

  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [requestedVersion, setRequestedVersion] = useState<string | null>(null);
  const [journeyTab, setJourneyTab] = useState<'baseline' | 'online'>('baseline');
  const [hoveredStep,setHoveredStep] = useState<HoveredRouteStep | null>(null);
  const detailRequest = useRef(0);
  const currentToken = useRef(token);
  currentToken.current = token;
  const shown: TripDetail | null = detail ?? latestTrip ?? null;
  const online = journeyTab === 'online' ? shown?.onlineJourney : undefined;
  const route = online ?? shown;
  const selectionOnly = !online && shown?.version.summary.routeSnapshotKind === 'SELECTION_ONLY';
  const shownPoints = useMemo(() => route ? buildPointsFromTrip(route.activities, route, !online) : [], [route,online]);
  const shownTimeZone = route?.timeZone ?? (!online && shown?.version.summary.timeZone === 'Asia/Shanghai' ? 'Asia/Shanghai' as const : undefined);

  useEffect(() => {
    detailRequest.current += 1;
    setDetail(null);
    setDetailError(null);
    setLoadingDetail(false);
    setJourneyTab('baseline');
    setRequestedVersion(null);
    if (token) {
      void loadVersions();
      void loadLatest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => () => { detailRequest.current += 1; }, []);

  // Background latest reads update the fallback only. An explicit history selection
  // (including its pending request or retry error) remains the user's current view.
  useEffect(() => { setJourneyTab('baseline'); }, [shown?.version.versionId]);

  const openVersion = async (versionId: string) => {
    const request = ++detailRequest.current;
    const requestToken = token;
    const isCurrent = () => request === detailRequest.current && requestToken === currentToken.current;
    setLoadingDetail(true);
    setDetailError(null);
    setRequestedVersion(versionId);
    setJourneyTab('baseline');
    try {
      const d = await loadTripById(versionId);
      if (!isCurrent()) return;
      setDetail(d);
    } catch (err) {
      if (!isCurrent()) return;
      setDetailError(err instanceof Error ? err.message : '加载失败');
      setDetail(null);
    } finally {
      if (isCurrent()) setLoadingDetail(false);
    }
  };

  if (!token) {
    return (
      <Paper variant="outlined" sx={{ p: 4, textAlign: 'center' }}>
        <Typography variant="h6">我的行程</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1, mb: 2 }}>
          登录后可查看已保存的行程版本。
        </Typography>
        <Button variant="contained" onClick={openAuth}>
          登录 / 注册
        </Button>
      </Paper>
    );
  }

  return (
    <Grid container spacing={2}>
      <Grid item xs={12} md={4}>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <HistoryIcon color="primary" />
            <Typography variant="subtitle1" sx={{ fontWeight: 600, flexGrow: 1 }}>
              行程版本（{versions.length}）
            </Typography>
            <Button size="small" disabled={versionsLoading} startIcon={<RefreshIcon />} onClick={() => void loadVersions()}>
              刷新
            </Button>
          </Box>
          <Divider sx={{ mb: 1 }} />
          {versionsLoading && <Typography role="status" variant="body2">正在读取版本列表…</Typography>}
          {versionsError && <Alert severity="error" action={<Button size="small" disabled={versionsLoading} onClick={() => void loadVersions()}>重试</Button>}>{versionsError}</Alert>}
          {versions.length === 0 && !versionsError && !versionsLoading ? (
            <Typography variant="body2" color="text.secondary">
              尚无已保存版本。到「规划」页生成行程后点击「保存为新版本」。
            </Typography>
          ) : (
            <List dense disablePadding>
              {versions.map((v) => {
                const isLatest = latestTrip?.version.versionId === v.versionId;
                return (
                  <ListItemButton key={v.versionId} selected={shown?.version.versionId === v.versionId} onClick={() => void openVersion(v.versionId)} sx={{ borderRadius: 1 }}>
                    <ListItemText
                      primary={
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                          <span>V{v.versionNo}</span>
                          <Chip size="small" variant="outlined" label={v.status} sx={{ height: 18, fontSize: 11 }} />
                          {isLatest && <Chip size="small" color="secondary" label="最新" sx={{ height: 18, fontSize: 11 }} />}
                        </Stack>
                      }
                      secondary={`${new Date(v.createdAt).toLocaleString('zh-CN')} · ${summaryLine(v.summary)}`}
                      secondaryTypographyProps={{ variant: 'caption' }}
                    />
                  </ListItemButton>
                );
              })}
            </List>
          )}

          <Divider sx={{ my: 1.5 }} />
          <Stack spacing={1}>
            <Typography variant="caption" color="text.secondary">此页查看已保存版本。需要调整或保存新方案，请回到顶部「规划」。</Typography>
            <Button startIcon={<CloudDownloadIcon />} disabled={latestLoading} onClick={() => {
              detailRequest.current += 1;
              setDetail(null);
              setDetailError(null);
              setLoadingDetail(false);
              setRequestedVersion(null);
              void loadLatest();
            }}>
              {latestLoading ? '正在读取最新结果…' : '读取最新查询结果'}
            </Button>
          </Stack>
        </Paper>
      </Grid>

      <Grid item xs={12} md={8}>
        <Paper variant="outlined" sx={{ p: 2, minHeight: 300 }}>
          {loadingDetail ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : detailError ? (
            <Alert severity="error" action={requestedVersion ? <Button size="small" onClick={() => void openVersion(requestedVersion)}>重试</Button> : undefined}>{detailError}</Alert>
          ) : shown ? (
            <>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {detail ? `版本 V${shown.version.versionNo}` : `最新查询结果 V${shown.version.versionNo}`}
                </Typography>
                <Chip size="small" label={shown.version.status} variant="outlined" />
                <Typography variant="caption" color="text.secondary">
                  {new Date(shown.version.createdAt).toLocaleString('zh-CN')}
                </Typography>
              </Box>

              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                已保存 V{shown.version.versionNo} · 执行基准。在线交通不会自动替换保存的景点、顺序与交通选择。
              </Typography>
              <Tabs aria-label="行程路线视图" value={online ? 'online' : 'baseline'} onChange={(_event, value: 'baseline' | 'online') => setJourneyTab(value)} variant="fullWidth" sx={{ mb: 1 }}>
                <Tab value="baseline" label="已保存执行基准" />
                <Tab value="online" label="当次在线交通" disabled={!shown.onlineJourney} />
              </Tabs>
              {online ? <>
                <Typography variant="caption" color="text.secondary">在线查询于 {new Date(online.queriedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}（北京时间） · 仅供本次核对</Typography>
                {!online.validation.passed && <Alert severity="warning" sx={{ my: 1 }}>当前在线交通不满足原定约束，请核对冲突并重新规划。</Alert>}
                <SummaryBar summary={online.summary} estimated={Boolean(online.validation.uncertainties?.length) || Boolean(online.legs?.some(leg => leg.source === 'estimate'))} />
              </> : <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{selectionOnly ? '已保存选择；交通耗时、费用和到达时刻待在线查询。' : summaryLine(shown.version.summary)}</Typography>}
              {shown.onlineStatus === 'unavailable' && <Alert severity="info" sx={{ mb: 1 }} action={<Button size="small" disabled={loadingDetail} onClick={() => void openVersion(shown.version.versionId)}>重新查询</Button>}>当前在线交通不可用，仍保留已保存的执行基准。</Alert>}
              {!route?.routeComplete && !selectionOnly && <Alert severity="info" sx={{ mb: 1 }}>该历史版本未记录完整起终点路线，保留原安排供查阅。</Alert>}
              <ValidationNotice validation={route?.validation} warnings={[
                ...(route?.warnings ?? []),
                ...(!online && shown.version.summary.feeComplete === false ? ['费用含未知项，记录金额不代表完整花费，请结合逐项提示核实。'] : []),
              ]} title={online ? '当次在线交通' : '已保存安排'} />
              {!online && <Alert severity="info" sx={{mb:1}}>离线无路线几何。保存版本仅包含出行安排；道路与指引需查看当次在线交通。</Alert>}
              <MapView points={shownPoints} height={300} hoveredStep={hoveredStep} onStepHover={setHoveredStep} />

              <Divider sx={{ my: 2 }} />

              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                {online ? '当次在线路线步骤' : '已保存执行步骤'}
              </Typography>
              <Timeline
                historical={!shownTimeZone}
                selectionOnly={Boolean(selectionOnly)}
                activities={route!.activities}
                origin={route?.origin}
                destination={route?.destination}
                legs={route?.legs}
                routeComplete={route?.routeComplete}
                timeZone={shownTimeZone}
                hoveredStep={hoveredStep}
                onStepHover={setHoveredStep}
                mustVisit={Array.isArray(shown.version.confirmedPrefSnapshot?.mustVisit) ? shown.version.confirmedPrefSnapshot.mustVisit as string[] : []}
              />
            </>
          ) : (
            <Typography variant="body2" color="text.secondary">
              选择左侧版本查看详情，或先在「规划」页生成并保存行程。
            </Typography>
          )}
        </Paper>
      </Grid>
    </Grid>
  );
}
