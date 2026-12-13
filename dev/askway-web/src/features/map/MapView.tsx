import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import AmapMap, { type CameraRequest, type DraftMapPoint, type MapCandidate } from './AmapMap';
import CanvasMap from './CanvasMap';
import type { AlongRoutePoi, Coord } from '../../api/types';
import type { HoveredRouteStep, MapPoint } from './types';
import { canDisplayLocation, MapFollowState } from './location-state';
import { useForegroundLocation } from './useForegroundLocation';
import { clusterAlongPois, POI_COLORS, POI_SYMBOLS } from './along-route-state';

interface MapViewProps {
  alongPois?:AlongRoutePoi[]; selectedPoiId?:string|null; onPoiSelect?:(id:string)=>void;
  points: MapPoint[]; height?: number; selectedId?: string | null; onSelect?: (id: string) => void;
  hoveredStep?: HoveredRouteStep | null; onStepHover?: (step: HoveredRouteStep | null) => void;
  draftPoints?: DraftMapPoint[]; candidate?: MapCandidate | null; pickMode?: boolean; pickSessionKey?: string;
  onPick?: (coord: Coord) => void; onAvailability?: (available: boolean) => void;
  scopeKey?: string; enableLocation?: boolean; location?: ReturnType<typeof useForegroundLocation>;
}
function hasAmapKey(): boolean { return ((import.meta.env.VITE_AMAP_JS_KEY as string | undefined)?.trim() ?? '').length > 0; }

/** The fallback never manufactures geographical picks from schematic pixels. */
export default function MapView({ points, height = 380, selectedId, onSelect, hoveredStep, onStepHover,
  alongPois, selectedPoiId, onPoiSelect, draftPoints, candidate, pickMode = false, pickSessionKey, onPick, onAvailability, scopeKey = '', enableLocation = false, location }: MapViewProps) {
  const configured = hasAmapKey();
  const [mode, setMode] = useState<'amap' | 'canvas'>(configured ? 'amap' : 'canvas');
  const [fallbackReason, setFallbackReason] = useState<string | null>(null), [ready, setReady] = useState(false);
  const ownLocation = useForegroundLocation(scopeKey, enableLocation && !location);
  const position = location ?? ownLocation, showLocation = enableLocation || !!location;
  const visibleFix = showLocation && canDisplayLocation(position.fix, performance.now()) ? position.fix : null;
  const follow = useRef(new MapFollowState()), [following, setFollowing] = useState(false);
  const sequence = useRef(0), [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null), [overview, setOverview] = useState(0);
  const visibility = useRef(true);
  const pushCamera = useCallback((point: Coord) => setCameraRequest({ ...point, seq: ++sequence.current }), []);
  const gesture = useCallback(() => { follow.current.userGesture(); setFollowing(false); }, []);
  const handleFail = useCallback((reason: string) => { setFallbackReason(reason); setMode('canvas'); setReady(false); follow.current.userGesture(); setFollowing(false); }, []);
  const handleReady = useCallback(() => setReady(true), []);
  useEffect(() => { setMode(configured ? 'amap' : 'canvas'); setFallbackReason(null); setReady(false); }, [configured]);
  useEffect(() => { onAvailability?.(ready && mode === 'amap'); }, [ready, mode, onAvailability]);
  useEffect(() => { if (pickMode) { follow.current.pickMode(); setFollowing(false); } }, [pickMode]);
  useEffect(() => {
    if (!showLocation || position.status === 'HIDDEN') { visibility.current = false; follow.current.setVisible(false); setFollowing(false); }
    else if (!visibility.current) { visibility.current = true; follow.current.setVisible(true); setFollowing(false); }
  }, [position.status, showLocation]);
  useEffect(() => { if (showLocation && ready && visibleFix && follow.current.onFix(true)) pushCamera(visibleFix); }, [visibleFix, ready, showLocation, pushCamera]);
  const poiGroups=useCallback((zoom:number)=>clusterAlongPois(alongPois??[],zoom).map(group=>group.map(poi=>({id:poi.id,name:poi.name,...poi.coord,color:POI_COLORS[poi.category],symbol:POI_SYMBOLS[poi.category]}))),[alongPois]);
  const controls = { minHeight: 48, minWidth: 48 };
  return <Box>
    {!configured && <Alert severity="info" sx={{ mb: 1 }}>底图未配置，当前为坐标投影示意。实线仅来自已查询道路片段；路线缺口以虚线和「路线待查询」标记。地图取点不可用，可搜索、选择库内或手动填写坐标。</Alert>}
    {fallbackReason && <Alert severity="warning" sx={{ mb: 1 }} action={configured ? <Button sx={controls} color="inherit" onClick={() => { setFallbackReason(null); setMode('amap'); setReady(false); }}>重试高德</Button> : undefined}>已自动降级为自绘地图：{fallbackReason}。地图取点不可用，可继续使用手动入口；行程数据不受影响。</Alert>}
    {mode === 'amap' && configured ? <AmapMap points={points} height={height} onFail={handleFail} onReady={handleReady}
      selectedId={selectedId} onSelect={onSelect} hoveredStep={hoveredStep} onStepHover={onStepHover}
      poiScopeKey={scopeKey} poiGroups={poiGroups} selectedPoiId={selectedPoiId} onPoiSelect={onPoiSelect}
      draftPoints={draftPoints} candidate={candidate} position={visibleFix}
      pickMode={pickMode} pickSessionKey={pickSessionKey} onPick={onPick} onUserGesture={gesture} cameraRequest={cameraRequest} overviewRequest={overview} />
      : <CanvasMap points={points} height={height} selectedId={selectedId} onSelect={onSelect} hoveredStep={hoveredStep} />}
    {mode === 'canvas' && !!alongPois?.length && <Typography variant="caption" sx={{display:'block',mt:1}}>示意图不绘制沿途地点；请使用沿途列表查看和选择。</Typography>}
    <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mt: 1 }}>
      {showLocation && <>
        <Button sx={controls} variant="outlined" onClick={position.request}>当前位置</Button>
        <Button sx={controls} disabled={!ready || !position.fix} onClick={() => { const fix = position.currentFix(); if (fix && follow.current.recenter(true)) pushCamera(fix); }}>回中</Button>
        <Button sx={controls} disabled={!ready || pickMode} aria-pressed={following} onClick={() => {
          const fix = position.currentFix(); const move = follow.current.toggle(!!fix); setFollowing(follow.current.following);
          if (move && fix) pushCamera(fix); else if (follow.current.following) position.request();
        }}>{following ? '关闭跟随' : '开启跟随'}</Button>
      </>}
      <Button sx={controls} disabled={!ready || (!points.length && !draftPoints?.length)} onClick={() => { follow.current.overview(); setFollowing(false); setOverview(value => value + 1); }}>看全程</Button>
    </Stack>
    {showLocation && <Typography variant="caption" role="status" sx={{ display: 'block', mt: 1 }}>{position.message}{position.fix ? ' · 精度约' + Math.round(position.fix.accuracyMeters) + '米' : ''}{following && !position.fix ? ' · 跟随已开启，等待有效位置' : ''}</Typography>}
    {pickMode && <Alert severity={ready ? 'info' : 'warning'} sx={{ mt: 1 }}>{ready ? '选点模式：点击地图空白处；触屏请长按。候选需确认并应用，才会改变条件。' : '底图尚未就绪，不能从示意像素取得地点；可搜索、选择库内或手动填写。'}</Alert>}
    {onSelect && <Stack direction="row" sx={{ gap: .5, flexWrap: 'wrap', mt: 1 }}>{points.filter(point => point.role === 'attraction' || point.stopId).map(point => <Button sx={controls} key={point.id} variant={selectedId === point.id ? 'contained' : 'outlined'} aria-pressed={selectedId === point.id} onClick={() => onSelect(point.id)}>{point.seq}. {point.name}</Button>)}</Stack>}
    {points.some(point => point.stopId) && <Stack spacing={.5} sx={{ mt: 1 }} aria-label="地图路线点">{points.filter(point => point.stopId).map(point => <Typography key={point.id} variant="caption">{point.name} · {point.stayMinutes ? '用户停留 ' + point.stayMinutes + ' 分钟' : '仅经过'} · {point.stopSource === 'LIBRARY' ? '自有景点库' : '未核验 · 该地点由你选定，位置可能变化'}</Typography>)}</Stack>}
  </Box>;
}
