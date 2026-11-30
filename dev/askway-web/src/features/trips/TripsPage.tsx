import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Accordion, AccordionSummary, AccordionDetails,
  Dialog, DialogActions, DialogContent, DialogTitle,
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
  Skeleton,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import HistoryIcon from '@mui/icons-material/History';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RefreshIcon from '@mui/icons-material/Refresh';
import CloudDownloadIcon from '@mui/icons-material/CloudDownload';
import { useAppContext } from '../../state/AppContext';
import Timeline from '../itinerary/Timeline';
import TripShareDialog from './TripShareDialog';
import ValidationNotice from '../itinerary/ValidationNotice';
import SummaryBar from '../itinerary/SummaryBar';
import { routeCountLabel } from '../itinerary/route-count';
import MapView from '../map/MapView';
import { buildPointsFromTrip } from '../map/types';
import type { HoveredRouteStep } from '../map/types';
import type { AlongRoutePoi, PoiCategory, TripDetail, TripVersion } from '../../api/types';
import { useAlongRoutePois } from '../map/useAlongRoutePois';
import AlongRoutePoiPanel from '../map/AlongRoutePoiPanel';
import { candidateFromAlongPoi, ForegroundPoiTracker, POI_CATEGORIES, rememberPoiDraftIntent, type AlongPoiSelection } from '../map/along-route-state';
import { VersionRouteRefreshOperation, type VersionRouteRefreshState } from './version-route-refresh';

/** 把 TripVersion.summary 转成可读片段。 */
function summaryLine(summary: Record<string, unknown>, routeStops?: unknown): string {
  const parts: string[] = [];
  if (typeof summary.totalMinutes === 'number') parts.push(`时长 ${summary.totalMinutes} 分`);
  if (typeof summary.totalFee === 'number') parts.push(`${summary.feeComplete === false ? '已计入的估计费用' : '记录费用'} ¥${summary.totalFee}`);
  if (typeof summary.walkMeters === 'number') {
    const incomplete = summary.walkComplete === false || (summary.walkComplete !== true && Array.isArray(summary.travelModes) && summary.travelModes.includes('BUS'));
    parts.push(incomplete ? `已知步行 ${summary.walkMeters} 米（接驳待查询）` : `步行 ${summary.walkMeters} 米`);
  }
  const routeCount = routeCountLabel(summary.spotCount, routeStops);
  if (routeCount) parts.push(routeCount);
  return parts.join(' · ') || '（无汇总）';
}

/**
 * TripsPage —— 我的行程：版本列表 + 详情 + 保存新版本。
 *
 * 语义区分：「最新查询结果」（GET latest）与「历史版本」（点击列表项按版本读取）。
 */
export default function TripsPage() {
  const navigate=useNavigate();
  const [shareOpen,setShareOpen]=useState(false);
  const { user,condition,attractions,busy,token, versions, versionsError, versionsLoading, latestLoading, latestTrip, loadVersions, loadLatest, loadTripById, prepareTripRouteRefresh, openAuth } =
    useAppContext();

  const [poiSelectedId,setPoiSelectedId]=useState<string|null>(null),[poiCategories,setPoiCategories]=useState<PoiCategory[]>(POI_CATEGORIES);
  const [targetChoice,setTargetChoice]=useState<{selection:AlongPoiSelection;scope:string}|null>(null);
  const currentDraftScope=`${token ?? ''}:${condition?.preference.prefId ?? ''}`;
  const liveDraftScope=useRef(currentDraftScope);liveDraftScope.current=currentDraftScope;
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
  const journeys=useMemo(()=>{const groups=new Map<string,TripVersion[]>();for(const version of versions){const key=typeof version.summary.journeyId==='string'?version.summary.journeyId:'legacy';groups.set(key,[...(groups.get(key)??[]),version])}return [...groups.entries()].map(([id,revisions])=>({id,revisions:revisions.sort((a,b)=>b.versionNo-a.versionNo)}));},[versions]);
  const refreshDependencies=useRef({loadTripById,prepareTripRouteRefresh});refreshDependencies.current={loadTripById,prepareTripRouteRefresh};
  const refreshOperationRef=useRef<VersionRouteRefreshOperation|null>(null);
  if(!refreshOperationRef.current)refreshOperationRef.current=new VersionRouteRefreshOperation({
    prepare:(id,isCurrent)=>refreshDependencies.current.prepareTripRouteRefresh(id,{isCurrent}),
    load:(id,alongRouteRefreshIntent,isCurrent)=>refreshDependencies.current.loadTripById(id,{alongRouteRefreshIntent,isCurrent}),
  });
  const refreshOperation=refreshOperationRef.current;
  refreshOperation.bind(token??'',requestedVersion??shown?.version.versionId);
  const [refreshState,setRefreshState]=useState<VersionRouteRefreshState>(refreshOperation.state);
  const refreshing=refreshState.phase==='PREPARING'||refreshState.phase==='LOADING';
  const online = journeyTab === 'online' ? shown?.onlineJourney : undefined;
  const route = online ?? shown;
  const selectionOnly = !online && shown?.version.summary.routeSnapshotKind === 'SELECTION_ONLY';
  const shownPoints = useMemo(() => route ? buildPointsFromTrip(route.activities, route, !online) : [], [route,online]);
  const poiState=useAlongRoutePois(`${token ?? ''}:history:${shown?.version.versionId ?? ''}`,shown?.alongRouteContext,Boolean(token&&online&&!loadingDetail),token??'');
  const poiItems=poiState.result?.items;
  const poiTrackerRef=useRef<ForegroundPoiTracker|null>(null);if(!poiTrackerRef.current)poiTrackerRef.current=new ForegroundPoiTracker();
  const poiTracker=poiTrackerRef.current;
  poiTracker.bind(`${token??''}:history:${shown?.version.versionId??''}:${journeyTab}`,shown?.alongRouteContext,online?.legs,Boolean(token&&online&&!loadingDetail&&(typeof document==='undefined'||!document.hidden)));
  useEffect(()=>()=>poiTracker.reset(),[poiTracker]);
  const visiblePois=useMemo(()=>(poiItems??[]).filter(p=>poiCategories.includes(p.category)),[poiItems,poiCategories]);
  const poiView=useMemo(()=>poiTracker.sort(poiItems??[],online?.legs,null,performance.now()),[poiTracker,poiItems,online?.legs,token,shown?.version.versionId,journeyTab,loadingDetail,shown?.alongRouteContext?.contextId,shown?.alongRouteContext?.geometryRevision,shown?.alongRouteContext?.expiresAt]);
  const historyJoin=(poi:AlongRoutePoi)=>{
    const selected=candidateFromAlongPoi(poi,attractions??[]);
    if(selected&&condition&&!busy)setTargetChoice({selection:selected,scope:currentDraftScope});
  };
  useEffect(()=>{setTargetChoice(null);setPoiSelectedId(null);},[token,shown?.version.versionId,condition?.preference.prefId]);
  const shownTimeZone = route?.timeZone ?? (!online && shown?.version.summary.timeZone === 'Asia/Shanghai' ? 'Asia/Shanghai' as const : undefined);

  useEffect(() => {
    detailRequest.current += 1;
    refreshOperation.cancel();setRefreshState(refreshOperation.state);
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

  useEffect(() => () => { detailRequest.current += 1;refreshOperation.cancel(); }, [refreshOperation]);

  // Background latest reads update the fallback only. An explicit history selection
  // (including its pending request or retry error) remains the user's current view.
  useEffect(() => { setJourneyTab('baseline'); }, [shown?.version.versionId]);

  const openVersion = async (versionId: string) => {
    refreshOperation.cancel();setRefreshState(refreshOperation.state);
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

  const refreshVersion=async(retry=false)=>{
    if(!shown||loadingDetail||!token)return;
    const versionId=shown.version.versionId,requestToken=token,request=++detailRequest.current;
    const isCurrent=()=>request===detailRequest.current&&requestToken===currentToken.current;
    setDetail(shown);setRequestedVersion(versionId);setDetailError(null);
    refreshOperation.bind(requestToken,versionId);
    const pending=retry?refreshOperation.retry():refreshOperation.begin();
    setRefreshState({...refreshOperation.state});
    const outcome=await pending;
    if(!isCurrent())return;
    setRefreshState({...refreshOperation.state});
    if(outcome){setDetail(outcome.detail);setJourneyTab(outcome.detail.onlineJourney?'online':'baseline');}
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
      <TripShareDialog open={shareOpen} trip={shown} onClose={()=>setShareOpen(false)}/>
      <Grid item xs={12} md={4}>
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <HistoryIcon color="primary" />
            <Typography variant="subtitle1" sx={{ fontWeight: 600, flexGrow: 1 }}>
              我的旅行（{journeys.length}）
            </Typography>
            <Button size="small" disabled={versionsLoading} startIcon={<RefreshIcon />} onClick={() => void loadVersions()}>
              刷新
            </Button>
          </Box>
          <Divider sx={{ mb: 1 }} />
          {versionsLoading && <Typography role="status" variant="body2">正在读取版本列表…</Typography>}
          {versionsLoading && !versions.length && <Box aria-hidden="true"><Skeleton animation={false} height={32}/><Skeleton animation={false} height={24}/><Skeleton animation={false} height={24}/></Box>}
          {versionsError && <Alert severity="error" action={<Button size="small" disabled={versionsLoading} onClick={() => void loadVersions()}>重试</Button>}>{versionsError}</Alert>}
          {versions.length === 0 && !versionsError && !versionsLoading ? (
            <Typography variant="body2" color="text.secondary">
              尚无已保存旅行。到「问途」生成路线并保存，就能在手机继续。
            </Typography>
          ) : (
            <Stack spacing={2}>
              {journeys.map(group=>{const first=group.revisions[0]!;const isCurrent=group.revisions.some(v=>v.versionId===latestTrip?.version.versionId);const pref=first.confirmedPrefSnapshot??{};return <Box key={group.id} sx={{border:'1px solid',borderColor:isCurrent?'primary.main':'divider',borderRadius:2,p:1.5}}>
                <Stack direction="row" sx={{gap:1,flexWrap:'wrap',mb:1}}><Typography variant="subtitle2">{group.id==='legacy'?'历史旅行':String(pref.tripDate??'未命名旅行')}</Typography>{isCurrent&&<Chip size="small" color="primary" label="最近旅行"/>}</Stack>
                <Typography variant="body2" sx={{mb:1}}>{String(pref.origin??'起点')} → {String(pref.destination??'终点')}</Typography>
                <ListItemButton selected={shown?.version.versionId===first.versionId} onClick={()=>openVersion(first.versionId)} sx={{borderRadius:1}}><ListItemText primary={'查看最新安排 · V'+first.versionNo} secondary={summaryLine(first.summary, first.confirmedPrefSnapshot?.routeStops)} secondaryTypographyProps={{variant:'body2'}}/></ListItemButton>
                {group.revisions.length>1&&<Accordion elevation={0} disableGutters><AccordionSummary expandIcon={<ExpandMoreIcon/>}><Typography variant="body2">历史修订（{group.revisions.length-1}）</Typography></AccordionSummary><AccordionDetails sx={{p:0}}><List dense disablePadding>{group.revisions.slice(1).map(v=><ListItemButton key={v.versionId} selected={shown?.version.versionId===v.versionId} onClick={()=>openVersion(v.versionId)}><ListItemText primary={'修订 V'+v.versionNo} secondary={new Date(v.createdAt).toLocaleString('zh-CN')+' · '+summaryLine(v.summary, v.confirmedPrefSnapshot?.routeStops)}/></ListItemButton>)}</List></AccordionDetails></Accordion>}
              </Box>})}
            </Stack>
          )}

          <Divider sx={{ my: 1.5 }} />
          <Stack spacing={1}>
            <Typography variant="body2" color="text.secondary">此页查看已保存版本。需要调整或保存新方案，请回到「问途」。</Typography>
            <Button variant="outlined" disabled={!shown} onClick={()=>setShareOpen(true)}>选择地点并预览分享</Button>
            <Button startIcon={<CloudDownloadIcon />} disabled={latestLoading} onClick={() => {
              detailRequest.current += 1;
              refreshOperation.cancel();setRefreshState(refreshOperation.state);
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
                <Typography variant="body2" color="text.secondary">
                  {new Date(shown.version.createdAt).toLocaleString('zh-CN')}
                </Typography>
              </Box>

              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                已保存 V{shown.version.versionNo} · 执行基准。在线交通不会自动替换保存的景点、顺序与交通选择。
              </Typography>
              <Stack direction={{xs:'column',sm:'row'}} spacing={1} sx={{mb:1}}>
                <Button data-testid="trip-online-refresh" variant="outlined" startIcon={<RefreshIcon />} disabled={refreshing||loadingDetail} onClick={()=>refreshVersion()} sx={{minHeight:48}}>刷新当前在线路线参考</Button>
                {refreshState.canRetry&&<Button data-testid="trip-online-refresh-retry" disabled={refreshing} onClick={()=>refreshVersion(true)} sx={{minHeight:48}}>重试同一次刷新</Button>}
              </Stack>
              {refreshing&&<Typography role="status" variant="body2" sx={{mb:1}}>正在刷新本次在线路线参考…</Typography>}
              {refreshState.notice&&<Alert severity="info" sx={{mb:1}}>{refreshState.notice}</Alert>}
              {!shown.alongRouteContext&&!refreshing&&<Alert data-testid="trip-along-refresh-needed" severity="info" sx={{mb:1}}>沿途信息需要明确刷新。可点击“刷新当前在线路线参考”；已保存安排仍可查看。</Alert>}
              <Tabs aria-label="行程路线视图" value={online ? 'online' : 'baseline'} onChange={(_event, value: 'baseline' | 'online') => setJourneyTab(value)} variant="fullWidth" sx={{ mb: 1 }}>
                <Tab value="baseline" label="已保存执行基准" />
                <Tab value="online" label="当次在线交通" disabled={!shown.onlineJourney} />
              </Tabs>
              {online ? <>
                <Typography variant="body2" color="text.secondary">在线查询于 {new Date(online.queriedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}（北京时间） · 仅供本次核对</Typography>
                {!online.validation.passed && <Alert severity="warning" sx={{ my: 1 }}>当前在线交通不满足原定约束，请核对冲突并重新规划。</Alert>}
                <SummaryBar summary={online.summary} routeStops={online.routeStops ?? shown.routeStops} estimated={Boolean(online.validation.uncertainties?.length) || Boolean(online.legs?.some(leg => leg.source === 'estimate'))} />
              </> : <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{selectionOnly ? '已保存选择；交通耗时、费用和到达时刻待在线查询。' : summaryLine(shown.version.summary, shown.routeStops ?? shown.version.confirmedPrefSnapshot?.routeStops)}</Typography>}
              {shown.onlineStatus === 'unavailable' && <Alert severity="info" sx={{ mb: 1 }} action={<Button size="small" disabled={refreshing||loadingDetail} onClick={() => refreshVersion(refreshState.canRetry)}>重新查询</Button>}>当前在线交通不可用，仍保留已保存的执行基准。</Alert>}
              {!route?.routeComplete && !selectionOnly && <Alert severity="info" sx={{ mb: 1 }}>该历史版本未记录完整起终点路线，保留原安排供查阅。</Alert>}
              <ValidationNotice validation={route?.validation} warnings={[
                ...(route?.warnings ?? []),
                ...(!online && shown.version.summary.feeComplete === false ? ['费用含未知项，记录金额不代表完整花费，请结合逐项提示核实。'] : []),
              ]} title={online ? '当次在线交通' : '已保存安排'} />
              {!online && <Alert severity="info" sx={{mb:1}}>离线无路线几何。保存版本仅包含出行安排；道路与指引需查看当次在线交通。</Alert>}
              <MapView alongPois={visiblePois} selectedPoiId={poiSelectedId} onPoiSelect={setPoiSelectedId} points={shownPoints} height={300} hoveredStep={hoveredStep} onStepHover={setHoveredStep} />

              <Divider sx={{ my: 2 }} />

              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                {online ? '当次在线路线步骤' : '已保存执行步骤'}
              </Typography>
              <AlongRoutePoiPanel onRetry={()=>void poiState.retry()} canRetry={poiState.canRetry} state={poiState} view={poiView} categories={poiCategories} selectedId={poiSelectedId} onSelect={setPoiSelectedId} onCategories={setPoiCategories} onJoin={historyJoin} joinBlockedReason={busy?'当前操作处理中，请稍后加入。':!condition?'请先读取当前草稿，再选择加入目标。':null} origin={route?.origin} mode={route?.legs?.[0]?.mode ?? 'WALK'}/>
              <Timeline
                routeStops={route?.routeStops}
                waypointMode={route?.waypointMode}
                stayEvents={route?.stayEvents}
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
      <Dialog open={!!targetChoice&&targetChoice.scope===currentDraftScope} onClose={()=>setTargetChoice(null)} fullWidth maxWidth="sm" aria-labelledby="poi-target-title" data-testid="poi-target-dialog">
        <DialogTitle id="poi-target-title">选择加入目标</DialogTitle><DialogContent><Typography>将「{targetChoice?.selection.name}」加入当前出行草稿「{condition?.preference.origin ?? '起点待定'} → {condition?.preference.destination ?? '终点待定'}」。已保存 V{shown?.version.versionNo} 保留原安排。</Typography><Typography sx={{mt:1}}>接下来在规划页确认候选、插入位置和停留，点击应用才会更新草稿。</Typography></DialogContent>
        <DialogActions><Button sx={{minHeight:48}} onClick={()=>setTargetChoice(null)}>取消加入</Button><Button sx={{minHeight:48}} variant="contained" disabled={busy||!condition||!user} data-testid="poi-target-confirm" onClick={()=>{
          if(!targetChoice||!condition||!user||targetChoice.scope!==liveDraftScope.current)return;
          rememberPoiDraftIntent(targetChoice.selection,user.userId,condition.preference.prefId);setTargetChoice(null);navigate('/plan');
        }}>确认加入当前草稿</Button></DialogActions>
      </Dialog>
    </Grid>
  );
}
