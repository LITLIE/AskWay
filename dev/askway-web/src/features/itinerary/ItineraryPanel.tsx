import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import PlanComparison from './PlanComparison';
import MapView from '../map/MapView';
import { buildPointsFromPlan, buildPointsFromTrip } from '../map/types';
import type { HoveredRouteStep } from '../map/types';
import { useRouteGeometry } from '../map/useRouteGeometry';
import type { AlongRoutePoi, Attraction, PoiCategory, RouteStop, WaypointMode } from '../../api/types';
import { useAlongRoutePois } from '../map/useAlongRoutePois';
import { useForegroundLocation } from '../map/useForegroundLocation';
import AlongRoutePoiPanel from '../map/AlongRoutePoiPanel';
import RouteStopEditor from '../condition/RouteStopEditor';
import { candidateFromAlongPoi, ForegroundPoiTracker, POI_CATEGORIES, poiJoinBlockReason, takePoiDraftIntent, type AlongPoiSelection } from '../map/along-route-state';

/**
 * ItineraryPanel —— 行程方案区：汇总 + 地图 + 时间轴 + 解释抽屉 + 保存/重算。
 *
 * 语义区分：
 *   - 「当前方案」= 本次规划生成/重算的 itinerary
 *   - 「已保存安排」= 最近一次成功保存的版本（savedTrip）
 *   - 「最新查询结果」= GET /api/trips/latest（跨端一致性基准）
 */
export default function ItineraryPanel({ locationSuspended = false }: { locationSuspended?: boolean } = {}) {
  const navigate = useNavigate();
  const {
    token,
    condition,
    attractions,
    itinerary,
    routeRepairSessionKey,
    routeRepairRequiresReview,
    applyRouteRepairs,
    lastChanges,
    canUndo,
    adjustmentPreview,
    waypointSuggestionPreview,
    ignoreWaypointSuggestions,
    saveReview,
    workflowError,
    adoptionUncertain,
    adoptingAdjustment,
    undoUncertain,
    saveUncertain,
    reconcileAdjustment,
    planNeedsRegeneration,
    adoptAdjustment,
    discardAdjustment,
    retryAdjustment,
    acceptSaveReview,
    retrySaveReview,
    discardSaveReview,
    refreshCondition,
    latestLoading,
    savedTrip,
    savedReceipt,
    planDirty,
    user,
    latestTrip,
    busy,
    generate,
    saveRouteStops, confirmCondition,
    recompute,
    undoRecompute,
    persistTrip,
    loadLatest,
  } = useAppContext();

  const draftScope=`${token ?? ''}:${condition?.preference.prefId ?? ''}`;
  const latestDraftScope=useRef(draftScope);latestDraftScope.current=draftScope;
  const poiSelectionScope=useRef(draftScope);
  const [poiSelection,setPoiSelection]=useState<AlongPoiSelection|null>(null);
  const [poiSelectedId,setPoiSelectedId]=useState<string|null>(null);
  const [poiCategories,setPoiCategories]=useState<PoiCategory[]>(POI_CATEGORIES);
  const [poiNotice,setPoiNotice]=useState<string|null>(null);
  const location=useForegroundLocation(draftScope,!locationSuspended&&!poiSelection);
  useEffect(()=>{setPoiSelection(null);setPoiNotice(null);setPoiSelectedId(null);if(user?.userId&&condition?.preference.prefId){poiSelectionScope.current=draftScope;setPoiSelection(takePoiDraftIntent(user.userId,condition.preference.prefId));}},[token,user?.userId,condition?.preference.prefId]);
  const [whyOpen, setWhyOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredStep,setHoveredStep] = useState<HoveredRouteStep | null>(null);
  const [tripTab, setTripTab] = useState<'saved' | 'latest'>('saved');
  const [replaceFrom, setReplaceFrom] = useState<{ id: string; name: string } | null>(null);
  const [replaceTo, setReplaceTo] = useState<Attraction | null>(null);
  useEffect(() => { setReplaceFrom(null); setReplaceTo(null); }, [token]);

  useEffect(() => {
    if (latestTrip) setTripTab('latest');
  }, [latestTrip]);

  const confirmed = condition?.preference.status === 'CONFIRMED';
  const planReady = Boolean(itinerary?.planReceipt) && !planNeedsRegeneration;
  const saveBlockedReason = tripSaveBlockReason(itinerary);
  const estimated = itinerary?.validation.verdict === 'ESTIMATED' || Boolean(itinerary?.validation.uncertainties?.length) || Boolean(itinerary?.estimated) || Boolean(itinerary?.activities.some((a) => a.legSource === 'estimate'));

  const geometry = useRouteGeometry(itinerary?.legs, `${token ?? ''}:${routeRepairSessionKey ?? itinerary?.planReceipt ?? ''}`, {
    enabled:Boolean(token && itinerary?.planReceipt && !planNeedsRegeneration), alongRouteContext:itinerary?.alongRouteContext,
  });
  useEffect(()=>{
    if (!routeRepairRequiresReview && !geometry.running && geometry.routeSelections.length && !busy && !adjustmentPreview && !saveReview && !adoptionUncertain && !undoUncertain && !saveUncertain && planReady) {
      void applyRouteRepairs(geometry.routeSelections);
    }
  },[routeRepairRequiresReview,geometry.running,geometry.routeSelections,busy,adjustmentPreview,saveReview,adoptionUncertain,undoUncertain,saveUncertain,planReady,applyRouteRepairs]);
  const displayJourney = useMemo(()=>itinerary ? {...itinerary,legs:geometry.legs} : undefined,[itinerary,geometry.legs]);

  const poiState=useAlongRoutePois(`${draftScope}:${itinerary?.planReceipt ?? ''}`,geometry.alongRouteContext,Boolean(token&&planReady&&!geometry.running),token??'');
  const poiItems=poiState.result?.items;
  const poiTrackerRef=useRef<ForegroundPoiTracker|null>(null);if(!poiTrackerRef.current)poiTrackerRef.current=new ForegroundPoiTracker();
  const poiTracker=poiTrackerRef.current;
  const poiPositionEnabled=Boolean(token&&planReady&&!geometry.running&&!locationSuspended&&!poiSelection&&location.status!=='HIDDEN'&&(typeof document==='undefined'||!document.hidden));
  poiTracker.bind(`${draftScope}:${itinerary?.planReceipt??''}`,geometry.alongRouteContext,geometry.legs,poiPositionEnabled);
  useEffect(()=>()=>poiTracker.reset(),[poiTracker]);
  const visiblePois=useMemo(()=>(poiItems??[]).filter(p=>poiCategories.includes(p.category)),[poiItems,poiCategories]);
  const poiView=useMemo(()=>poiTracker.sort(poiItems??[],geometry.legs,location.fix,performance.now()),[poiTracker,poiItems,geometry.legs,location.fix,poiPositionEnabled,draftScope,itinerary?.planReceipt,geometry.alongRouteContext?.contextId,geometry.alongRouteContext?.geometryRevision,geometry.alongRouteContext?.expiresAt]);
  const joinBlocked=busy?'当前操作处理中，请稍后加入。':!condition?'请先读取当前出行草稿。':(condition.preference.routeStops?.filter(s=>s.role==='WAYPOINT').length??0)>=5?'已达到5个途经点上限，请先调整路线点。':null;
  const joinPoi=(poi:AlongRoutePoi)=>{
    if(poi.name.trim().length>64){setPoiNotice('名称较长，请在路线点编辑器用短名确认后加入。');return;}
    const selected=candidateFromAlongPoi(poi,attractions),reason=poiJoinBlockReason(selected,condition?.preference.routeStops,busy);
    if(reason){setPoiNotice(reason);return;}setPoiNotice(null);poiSelectionScope.current=draftScope;setPoiSelection(selected);
  };
  const applyPoi=async(stops:RouteStop[],mode:WaypointMode=condition?.preference.waypointMode??'MANUAL')=>{
    const expected=draftScope;if(latestDraftScope.current!==expected||busy)return false;
    const updated=await saveRouteStops(stops,mode);if(!updated||latestDraftScope.current!==expected)return false;
    await confirmCondition();if(latestDraftScope.current!==expected)return false;
    await generate();return latestDraftScope.current===expected;
  };
  const planPoints = useMemo(
    () => (itinerary ? buildPointsFromPlan(itinerary.activities, attractions, displayJourney) : []),
    [itinerary, attractions,displayJourney]
  );

  /** 保存（带乐观锁）；冲突时由 context 置 versionConflict，弹窗让用户选择。
   *  基准版本 = 客户端「已知的最新版本」：刷新后使用最新查询结果。 */
  const handleSave = async () => {
    await persistTrip(latestTrip?.version.versionNo ?? savedTrip?.version.versionNo);
  };

  const shownTrip = tripTab === 'saved' ? savedTrip : latestTrip;
  const shownPoints = useMemo(() => (shownTrip ? buildPointsFromTrip(shownTrip.activities, shownTrip, true) : []), [shownTrip]);
  const replacements = attractions.filter((spot) => !itinerary?.activities.some((activity) => activity.attractionId === spot.attractionId));
  const replaceSpot = async () => {
    if (!replaceFrom || !replaceTo || busy) return;
    const changed = await recompute({ replace: { fromAttractionId: replaceFrom.id, toAttractionId: replaceTo.attractionId } });
    if (changed) { setReplaceFrom(null); setReplaceTo(null); }
  };

  return (
    <Paper component="section" aria-label="当前行程" variant="outlined" sx={{ p: { xs: 1.5, md: 2.5 } }}>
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
            <Button variant="contained" color="secondary" startIcon={<SaveIcon />} disabled={!token || !confirmed || busy || undoUncertain || !planReady || !itinerary.validation.passed || (itinerary.activities.length === 0 && !itinerary.routeStops?.length) || Boolean(saveBlockedReason)} onClick={() => void handleSave()}>
              {saveUncertain ? '重试保存' : '保存为新版本'}
            </Button>
            {canUndo && <Button startIcon={<UndoIcon />} disabled={busy || !confirmed || !planReady} onClick={() => void undoRecompute()}>{undoUncertain ? '重试撤销并同步' : '撤销上次调整'}</Button>}
          </>
        )}
        {!itinerary && <Button startIcon={<CloudDownloadIcon />} disabled={!token || latestLoading} onClick={() => void loadLatest()}>
          {latestLoading ? '正在读取最新结果…' : '读取最新查询结果'}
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
          <Box component="summary" tabIndex={0} sx={{ cursor: 'pointer' }}>本次调整 · {lastChanges.length} 项变化{canUndo ? ' · 可撤销' : ''}</Box>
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
          {!planReady && <Alert severity="warning" sx={{ mt: 2 }} action={<Button disabled={busy} onClick={() => void refreshCondition()}>刷新条件</Button>}>当前方案需要重新生成后才能调整或保存。请先刷新条件，再点击「重新生成」；原路线仍可查阅。</Alert>}
          {saveUncertain && !saveReview && <Alert severity="warning" sx={{ mt: 2 }} action={<Button onClick={() => navigate('/trips')}>查看历史</Button>}>保存结果尚未确认，服务端可能已保存。请重试同步或查看历史版本。</Alert>}
          {undoUncertain && <Alert severity="warning" sx={{ mt: 2 }} action={<Button disabled={busy} onClick={() => void reconcileAdjustment()}>刷新条件并重新规划</Button>}>撤销结果尚未确认，服务端可能已经撤销。请重试撤销并同步；屏幕保留上次收到的路线供参考。</Alert>}
          {saveBlockedReason && <Alert severity="info" sx={{ mt: 2 }}>{saveBlockedReason}</Alert>}
          <ValidationNotice validation={itinerary.validation} warnings={itinerary.warnings} title={estimated ? '估算方案' : '出行核对'} />
          {geometry.running && <Typography role="status" variant="body2" sx={{display:'block',mt:1}}>正在补查路线几何；每段最多一次，同屏最多三段并发。</Typography>}
          {geometry.changedLegSeqs.map(seq=>{
            const manual=geometry.manualRouteSelections?.find(selection=>selection.legSeq===seq);
            const protectedSelection=geometry.protectedLegSeqs?.includes(seq);
            return <Alert key={seq} severity="info" sx={{mt:1}} action={<Button size="small" disabled={busy || !planReady || !manual} onClick={()=>{if(manual)void recompute({routeSelection:manual});}}>比较新路线</Button>}>
              {protectedSelection ? `第 ${seq} 段补查未返回你已选的方案，保留已选方案。路线待查询，可手动比较新路线。` : routeRepairRequiresReview ? `第 ${seq} 段补查取得新候选，保留当前安排。请手动比较并采用新路线。` : `第 ${seq} 段补查取得了新的路线，正在按原条件重新核算。通过校验后自动采用并更新后续时刻；校验失败时保留原安排与路线待查询标记。`}
            </Alert>;
          })}
          {geometry.changedLegSeqs.length > 0 && workflowError && <Alert severity="warning" sx={{mt:1}}>补查路线尚未采用：{workflowError}</Alert>}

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
            <SummaryBar summary={itinerary.summary} routeStops={itinerary.routeStops} estimated={estimated} />
          </Box>

          <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.05fr) minmax(0, 1fr)' }, gap: 2.5, alignItems: 'start' }}>
          <Box sx={{ minWidth: 0, position: { lg: 'sticky' }, top: 16 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>
              {itinerary.origin?.name ?? '起点'} → {itinerary.destination?.name ?? '终点'} · 路线地图
            </Typography>
            <MapView points={planPoints} height={440} scopeKey={`${token ?? ''}:${condition?.preference.prefId ?? ''}`} enableLocation={!locationSuspended&&!poiSelection} location={locationSuspended||poiSelection?undefined:location} alongPois={visiblePois} selectedPoiId={poiSelectedId} onPoiSelect={setPoiSelectedId} selectedId={selectedId} onSelect={setSelectedId} hoveredStep={hoveredStep} onStepHover={setHoveredStep} />
          </Box>
          <Box sx={{ minWidth: 0, maxHeight: { lg: 590 }, overflowY: { lg: 'auto' }, pr: { lg: 0.75 } }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            完整时间轴与分段导航
          </Typography>
          <Timeline
            routeStops={itinerary.routeStops}
            waypointMode={itinerary.waypointMode}
            stayEvents={itinerary.stayEvents}
            activities={itinerary.activities}
            origin={itinerary.origin}
            destination={itinerary.destination}
            legs={geometry.legs}
            routeComplete={itinerary.routeComplete}
            timeZone={itinerary.timeZone}
            actionable={Boolean(token) && confirmed && !busy && !undoUncertain && planReady}
            selectedId={selectedId}
            onSelect={setSelectedId}
            hoveredStep={hoveredStep}
            onStepHover={setHoveredStep}
            onRouteSelection={selection=>void recompute({routeSelection:selection})}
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
          <AlongRoutePoiPanel onRetry={()=>void poiState.retry()} canRetry={poiState.canRetry} state={poiState} view={poiView} categories={poiCategories} selectedId={poiSelectedId} onSelect={setPoiSelectedId} onCategories={setPoiCategories} onJoin={joinPoi} joinBlockedReason={joinBlocked} origin={itinerary.origin} mode={geometry.legs?.[0]?.mode ?? 'WALK'}/>
          {poiNotice&&<Alert severity="info" sx={{mt:1}}>{poiNotice}</Alert>}
          <Alert severity="info" sx={{ mt: 2 }}>保存景点、顺序和出行选择；在线路线会重新查询，耗时和费用可能变化。出发前请核对最新交通。</Alert>
        </>
      )}

      {savedReceipt && !planDirty && !saveUncertain && !undoUncertain && <Alert severity="success" sx={{ mt: 2 }}>
        <AlertTitle>已保存 V{savedReceipt.versionNo} · 在手机继续</AlertTitle>
        在 Android 问途中连接与此网页相同的服务，登录同一账号{user?.account ? `「${user.account}」` : ''}，打开「我的行程」并刷新，核对版本 V{savedReceipt.versionNo}。
        <Typography variant="body2" sx={{ mt: 0.75 }}>网页若运行在本机，手机需与电脑连接同一局域网，并使用电脑的局域网服务地址；手机上的 localhost 指向手机自身。</Typography>
        <Typography variant="body2">已保存版本是执行基准；在线交通查询仅供当次核对，不会自动替换已保存选择。</Typography>
      </Alert>}

      {(savedTrip || latestTrip) && (
        <Box component="details" sx={{ mt: 2 }}><Box component="summary" tabIndex={0} sx={{ cursor: 'pointer', fontWeight: 600 }}>查看已保存版本与最新查询</Box>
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
              <Typography variant="body2" color="text.secondary">
                共 {shownTrip.activities.length} 个行程点 · 创建于 {new Date(shownTrip.version.createdAt).toLocaleString('zh-CN')}
              </Typography>
              <Box sx={{ mt: 1 }}>
                <MapView points={shownPoints} height={260} />
              </Box>
              <Box component="details" sx={{ mt: 1.5 }}><Box component="summary" tabIndex={0} sx={{ cursor: 'pointer' }}>查看已保存的完整安排与核实提示</Box>
                <Typography variant="body2">已保存 V{shownTrip.version.versionNo} 是执行基准；到「我的行程」查看当次在线交通，不会自动替换保存版本。</Typography>
                <ValidationNotice validation={shownTrip.validation} warnings={shownTrip.warnings} />
                <Timeline routeStops={shownTrip.routeStops} waypointMode={shownTrip.waypointMode} stayEvents={shownTrip.stayEvents} selectionOnly={shownTrip.version.summary.routeSnapshotKind === 'SELECTION_ONLY'} activities={shownTrip.activities} origin={shownTrip.origin} destination={shownTrip.destination} legs={shownTrip.legs} routeComplete={shownTrip.routeComplete} timeZone={shownTrip.timeZone ?? (shownTrip.version.summary.timeZone === 'Asia/Shanghai' ? 'Asia/Shanghai' : undefined)} historical={!shownTrip.timeZone && shownTrip.version.summary.timeZone !== 'Asia/Shanghai'} />
              </Box>
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              暂无对应版本。
            </Typography>
          )}
        </Box>
      )}

      {poiSelection&&poiSelectionScope.current===draftScope&&condition&&<RouteStopEditor key={draftScope} preference={condition.preference} attractions={attractions} busy={busy} scopeKey={draftScope} initialCandidate={poiSelection} routePoints={planPoints} onApply={applyPoi} onClose={()=>setPoiSelection(null)} onReconcile={refreshCondition}/>}
      <WhyDrawer
        open={whyOpen}
        onClose={() => setWhyOpen(false)}
        explanations={itinerary?.explanations ?? []}
        warnings={itinerary?.warnings ?? []}
        adjustments={itinerary?.adjustments ?? []}
        validation={itinerary?.validation ?? null}
      />
      <Dialog open={Boolean(adjustmentPreview)} onClose={() => { if (!busy) discardAdjustment(); }} fullWidth maxWidth="md" aria-labelledby="adjustment-title">
        <DialogTitle id="adjustment-title">核对调整</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ mb: 2 }} variant="body2">{adoptionUncertain ? '采用结果尚未确认，服务端可能已经采用。请重试采用以同步结果，同步后可撤销；也可以刷新最新条件后重新规划。' : planNeedsRegeneration ? '方案条件或凭证已变化，请刷新条件后重新生成。屏幕保留原路线供参考。' : '当前路线与条件保持原样。核对以下变化后，选择采用调整或保留原方案。'}</Typography>
          {workflowError && <Alert severity="error" sx={{ mb: 2 }}>{workflowError}</Alert>}
          {adjustmentPreview && <PlanComparison before={adjustmentPreview.before} after={adjustmentPreview.after} changes={adjustmentPreview.changes} afterLabel="拟采用方案" attractions={attractions} />}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1, px: 3, py: 2, '& .MuiButton-root': { minHeight: 48, minWidth: 48 } }}>
          {adoptionUncertain ? <>
            <Button disabled={busy} onClick={() => void reconcileAdjustment()}>刷新条件并返回</Button>
            {!planNeedsRegeneration && <Button variant="contained" disabled={busy} onClick={() => void adoptAdjustment()}>{busy ? '正在同步…' : '重试采用并同步'}</Button>}
          </> : <>
          <Button disabled={busy} onClick={discardAdjustment}>{planNeedsRegeneration ? '关闭预览' : '保留原方案'}</Button>
          {waypointSuggestionPreview && <Button disabled={busy} color="warning" onClick={ignoreWaypointSuggestions}>忽略本次建议</Button>}
          {planNeedsRegeneration ? <Button disabled={busy} onClick={() => { discardAdjustment(); void refreshCondition(); }}>刷新条件并返回</Button> : <>
            {!adjustmentPreview?.proposalToken && <Button disabled={busy} onClick={() => void retryAdjustment()}>重新预览</Button>}
            <Button variant="contained" aria-busy={adoptingAdjustment} disabled={busy || !adjustmentPreview?.proposalToken || !adjustmentPreview.after.validation.passed} onClick={() => void adoptAdjustment()}>{adoptingAdjustment ? '正在采用…' : busy ? '正在处理…' : '采用调整'}</Button>
          </>}
          </>}
        </DialogActions>
      </Dialog>
      <Dialog open={Boolean(saveReview)} onClose={() => { if (!busy) discardSaveReview(); }} fullWidth maxWidth="md" aria-labelledby="save-review-title">
        <DialogTitle id="save-review-title">保存前核对最新路线</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ mb: 2 }} variant="body2">{saveUncertain ? '保存结果尚未确认，服务端可能已保存。请重试同一份已核对的结果以同步状态，或查看历史版本；此时不重新查询另一份报价。' : '最新查询与当前显示的路线有变化，尚未创建新版本。确认后保存下方已核对的结果；取消会保留当前方案。'}</Typography>
          {workflowError && <Alert severity="error" sx={{ mb: 2 }}>{workflowError}</Alert>}
          {saveReview && itinerary && <PlanComparison before={itinerary} after={saveReview.refreshedPlan} changes={saveReview.changes} afterLabel="最新查询方案" attractions={attractions} />}
          {saveReview && !saveReview.canSave && <Alert severity="warning" sx={{ mt: 2 }}>最新结果不能保存。请处理上方冲突，或重新查询交通。</Alert>}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1, px: 3, py: 2 }}>
          {saveUncertain ? <>
            <Button disabled={busy} onClick={() => navigate('/trips')}>查看历史版本</Button>
            {!planNeedsRegeneration && <Button variant="contained" disabled={busy || !saveReview?.reviewToken} onClick={() => void acceptSaveReview()}>{busy ? '正在同步…' : '重试保存并同步'}</Button>}
          </> : <>
          <Button disabled={busy} onClick={discardSaveReview}>取消保存，保留当前方案</Button>
          {planNeedsRegeneration ? <Button disabled={busy} onClick={() => { discardSaveReview(); void refreshCondition(); }}>刷新条件并返回</Button> : <>
            <Button disabled={busy} onClick={() => void retrySaveReview()}>重新查询</Button>
            <Button variant="contained" disabled={busy || !saveReview?.canSave || !saveReview.reviewToken || !saveReview.refreshedPlan.validation.passed} onClick={() => void acceptSaveReview()}>{busy ? '正在保存…' : '确认变化并保存'}</Button>
          </>}
          </>}
        </DialogActions>
      </Dialog>
      <Dialog open={replaceFrom !== null} onClose={() => { if (!busy) setReplaceFrom(null); }} fullWidth maxWidth="sm">
        <DialogTitle>替换「{replaceFrom?.name}」</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>选择一个新景点，先预览移出与加入后的完整路线，核对后再采用。</Typography>
          {workflowError && <Alert severity="error" sx={{ mb: 2 }}>{workflowError}</Alert>}
          <Autocomplete options={replacements} value={replaceTo} disabled={busy} getOptionLabel={(option) => option.name} isOptionEqualToValue={(a, b) => a.attractionId === b.attractionId} onChange={(_event, value) => setReplaceTo(value)} renderInput={(params) => <TextField {...params} label="替换为" placeholder="选择景点" />} noOptionsText="没有可替换的景点" />
          {replaceTo && <Typography variant="body2" color="warning.dark" sx={{ display: 'block', mt: 1 }}>开放：{replaceTo.openInfo?.text || '待核实'} · 门票：{replaceTo.feeInfo?.state === 'KNOWN' ? `${replaceTo.feeInfo.amount} 元` : '待核实'}</Typography>}
        </DialogContent>
        <DialogActions><Button disabled={busy} onClick={() => setReplaceFrom(null)}>取消</Button><Button variant="contained" disabled={!replaceTo || busy} onClick={() => void replaceSpot()}>预览替换</Button></DialogActions>
      </Dialog>

    </Paper>
  );
}
