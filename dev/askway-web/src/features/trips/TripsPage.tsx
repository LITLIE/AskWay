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
  Typography,
} from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import RefreshIcon from '@mui/icons-material/Refresh';
import CloudDownloadIcon from '@mui/icons-material/CloudDownload';
import { useAppContext } from '../../state/AppContext';
import { tripSaveBlockReason } from '../../utils/tripSave';
import Timeline from '../itinerary/Timeline';
import ValidationNotice from '../itinerary/ValidationNotice';
import MapView from '../map/MapView';
import { buildPointsFromTrip } from '../map/types';
import type { TripDetail } from '../../api/types';

/** 把 TripVersion.summary 转成可读片段。 */
function summaryLine(summary: Record<string, unknown>): string {
  const parts: string[] = [];
  if (typeof summary.totalMinutes === 'number') parts.push(`时长 ${summary.totalMinutes} 分`);
  if (typeof summary.totalFee === 'number') parts.push(`${summary.feeComplete === false ? '已计入的估计费用' : '记录费用'} ¥${summary.totalFee}`);
  if (typeof summary.walkMeters === 'number') parts.push(`步行 ${summary.walkMeters} 米`);
  if (typeof summary.spotCount === 'number') parts.push(`${summary.spotCount} 个景点`);
  return parts.join(' · ') || '（无汇总）';
}

/**
 * TripsPage —— 我的行程：版本列表 + 详情 + 保存新版本。
 *
 * 语义区分：「最新查询结果」（GET latest）与「历史版本」（点击列表项按版本读取）。
 */
export default function TripsPage() {
  const { token, condition, versions, latestTrip, savedTrip, itinerary, loadVersions, loadLatest, loadTripById, persistTrip, openAuth, busy } =
    useAppContext();

  const [detail, setDetail] = useState<TripDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailRequest = useRef(0);
  const currentToken = useRef(token);
  currentToken.current = token;
  const shown: TripDetail | null = detail ?? latestTrip ?? null;
  const shownPoints = useMemo(() => shown ? buildPointsFromTrip(shown.activities, shown) : [], [shown]);
  const shownTimeZone = shown?.timeZone ?? (shown?.version.summary.timeZone === 'Asia/Shanghai' ? 'Asia/Shanghai' as const : undefined);
  const saveBlockedReason = tripSaveBlockReason(itinerary);

  useEffect(() => {
    detailRequest.current += 1;
    setDetail(null);
    setDetailError(null);
    setLoadingDetail(false);
    if (token) {
      void loadVersions();
      void loadLatest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => () => { detailRequest.current += 1; }, []);

  useEffect(() => {
    detailRequest.current += 1;
    setDetail(null);
    setDetailError(null);
    setLoadingDetail(false);
  }, [latestTrip]);

  const openVersion = async (versionId: string) => {
    const request = ++detailRequest.current;
    const requestToken = token;
    const isCurrent = () => request === detailRequest.current && requestToken === currentToken.current;
    setLoadingDetail(true);
    setDetailError(null);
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
            <Button size="small" startIcon={<RefreshIcon />} onClick={() => void loadVersions()}>
              刷新
            </Button>
          </Box>
          <Divider sx={{ mb: 1 }} />
          {versions.length === 0 ? (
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
            {saveBlockedReason && <Alert severity="info">{saveBlockedReason}</Alert>}
            <Button
              variant="contained"
              color="secondary"
              disabled={!itinerary?.validation.passed || itinerary.activities.length === 0 || condition?.preference.status !== 'CONFIRMED' || busy || Boolean(saveBlockedReason)}
              onClick={() => void persistTrip(latestTrip?.version.versionNo ?? savedTrip?.version.versionNo)}
            >
              保存当前方案为新版本
            </Button>
            <Button startIcon={<CloudDownloadIcon />} disabled={busy} onClick={() => {
              detailRequest.current += 1;
              setDetail(null);
              setDetailError(null);
              setLoadingDetail(false);
              void loadLatest();
            }}>
              读取最新查询结果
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
            <Alert severity="error">{detailError}</Alert>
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
                {summaryLine(shown.version.summary)}
              </Typography>

              {!shown.routeComplete && <Alert severity="info" sx={{ mb: 1 }}>该历史版本未记录完整起终点路线，保留原安排供查阅。</Alert>}
              {shown.version.summary.feeComplete === false && <Alert severity="warning" sx={{ mb: 1 }}>费用含未知项，记录金额不代表完整花费，请结合逐项提示核实。</Alert>}
              {shown.warnings?.map((warning, index) => <Alert key={index} severity="warning" sx={{ mb: 1 }}>{warning}</Alert>)}
              <ValidationNotice validation={shown.validation} />
              <MapView points={shownPoints} height={300} />

              <Divider sx={{ my: 2 }} />

              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                执行步骤
              </Typography>
              <Timeline
                historical={!shownTimeZone}
                activities={shown.activities}
                origin={shown.origin}
                destination={shown.destination}
                legs={shown.legs}
                routeComplete={shown.routeComplete}
                timeZone={shownTimeZone}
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
