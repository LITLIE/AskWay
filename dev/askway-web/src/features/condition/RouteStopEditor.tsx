import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import type { Attraction, Preference, RouteStop, WaypointMode } from '../../api/types';
import type { MapPoint } from '../map/types';
import MapView from '../map/MapView';
import { canSelectLocation } from '../map/location-state';
import { useForegroundLocation } from '../map/useForegroundLocation';
import PlaceSearch from './PlaceSearch';
import { RouteStopEditSession } from './route-stop-selection';
import type { AlongPoiSelection } from '../map/along-route-state';
import { WAYPOINT_MODE_DESCRIPTIONS, WAYPOINT_MODE_LABELS } from '../plan/waypoint-suggestion-state';

const EMPTY_POINTS: MapPoint[] = [];
const sourceLabel: Record<RouteStop['source'], string> = { LIBRARY: '自有景点库', POI_SEARCH: '地点搜索', MAP_PICK: '地图选点', MY_LOCATION: '我的位置', USER_TEXT: '手工填写' };
const controls = { minHeight: 48, minWidth: 48 };
const roleLabel = (role: string, index?: number) => role === 'ORIGIN' ? '起点' : role === 'DESTINATION' ? '终点' : '途经点' + (index ?? '');

/** Stable identity transaction; only explicit apply leaves the local session. */
export default function RouteStopEditor({ preference, attractions, busy, onApply, onClose, scopeKey = '',
  initialTargetRole, initialCandidate, routePoints = EMPTY_POINTS, onReconcile }: {
  preference: Preference; attractions: Attraction[]; busy: boolean; onApply: (stops: RouteStop[], mode: WaypointMode) => Promise<boolean>; onClose: () => void;
  scopeKey?: string; initialTargetRole?: RouteStop['role']; initialCandidate?:AlongPoiSelection; routePoints?: MapPoint[]; onReconcile?: () => Promise<boolean>;
}) {
  const ref = useRef<RouteStopEditSession | null>(null);
  const initialStopId = useRef<string | null>(null);
  if (!ref.current) {
    ref.current = new RouteStopEditSession(preference, scopeKey);
    if (initialCandidate) { const id=ref.current.addWaypoint(); if(id) {initialStopId.current=id;ref.current.offer({...initialCandidate,targetStopId:id},ref.current.startRequest());} }
    if (initialTargetRole) { const target = ref.current.draft.find(stop => stop.role === initialTargetRole); if (target) ref.current.selectTarget(target.stopId); }
  }
  const session = ref.current;
  const [revision, setRevision] = useState(0), [pickMode, setPickMode] = useState(false), [mapReady, setMapReady] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const mounted = useRef(true), dragging = useRef<string | null>(null);
  const location = useForegroundLocation(scopeKey + ':' + preference.prefId);
  const refresh = () => { if (mounted.current) setRevision(value => value + 1); };
  useEffect(() => {
    mounted.current = true; session.activate();
    // StrictMode replays effects on the same editor. Reuse the placeholder identity and
    // restore only its untouched initial offer; never add another stop or overwrite user edits.
    const stop=initialStopId.current&&session.draft.find(s=>s.stopId===initialStopId.current);
    if(initialCandidate&&stop&&!stop.name.trim()&&!stop.lat.trim()&&!stop.lng.trim()) {
      session.selectTarget(stop.stopId);
      session.offer({...initialCandidate,targetStopId:stop.stopId},session.startRequest());refresh();
    }
    return () => { mounted.current = false; session.close(); };
  }, [session,initialCandidate]);
  const locked = busy || session.applying, target = session.draft.find(stop => stop.stopId === session.targetStopId)!;
  const draftPoints = useMemo(() => session.draft.filter(stop => stop.lat.trim() && stop.lng.trim() && Number.isFinite(Number(stop.lat)) && Number.isFinite(Number(stop.lng)))
    .map(stop => ({ stopId: stop.stopId, role: stop.role, name: stop.name, coord: { lat: Number(stop.lat), lng: Number(stop.lng) } })), [session.draft, revision]);
  const candidate = useMemo(() => session.candidate ? { name: session.candidate.name, ...session.candidate.coord } : null, [session.candidate, revision]);
  const close = () => { if (!locked) { session.close(); onClose(); } };
  const apply = async () => {
    if (locked || !session.waypointMode) return;
    const pending = session.apply(attractions, onApply); refresh();
    const applied = await pending; if (!mounted.current) return; if (applied) onClose(); else refresh();
  };
  const useMyLocation = (origin = false) => {
    if (locked) return;
    const fix = location.currentFix(true);
    if (!fix) { setNotice('需要30秒内、精度50米以内的位置，请等待新定位或手动选点。'); return; }
    if (origin) session.selectTarget(session.draft[0]!.stopId);
    session.offer({ targetStopId: session.targetStopId, name: '我的位置', coord: { lat: fix.lat, lng: fix.lng }, source: 'MY_LOCATION' }, session.startRequest());
    if (origin) { session.confirmCandidate(); setNotice('已固定一次当前位置并填入起点草稿；点击应用后才会改变条件。'); }
    else setNotice(null);
    refresh();
  };
  const precise = canSelectLocation(location.fix, performance.now());
  return <Dialog open fullWidth maxWidth="md" onClose={close} aria-labelledby="route-stop-title">
    <DialogTitle id="route-stop-title">设置路线点（{session.waypointMode ?? '未知模式'}）</DialogTitle>
    {initialCandidate && <Alert severity="info" sx={{mx:3,mb:1}} data-testid="poi-join-confirmation">加入目标：当前出行草稿。确认候选后，可用上移/下移选择途经插入位置，并设置停留；应用后重新生成路线。</Alert>}
    <DialogContent dividers>
      {!session.waypointMode && <Alert severity="error" sx={{ mb: 2 }}>未知途经模式，请升级客户端后核对条件。</Alert>}
      <TextField select SelectProps={{ native: true }} fullWidth label="途经模式" value={session.waypointMode ?? ''} disabled={locked || !session.waypointMode}
        InputLabelProps={{ shrink: true }} inputProps={{ 'aria-label': '途经模式' }} sx={{ mb: 1, '& .MuiInputBase-root': { minHeight: 48 } }}
        onChange={event => { if (session.setMode(event.target.value)) refresh(); }}>
        {!session.waypointMode && <option value="">未知途经模式</option>}
        {(['MANUAL', 'AUTO', 'MIXED'] as const).map(mode => <option key={mode} value={mode}>{WAYPOINT_MODE_LABELS[mode]}</option>)}
      </TextField>
      {session.waypointMode && <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{WAYPOINT_MODE_DESCRIPTIONS[session.waypointMode]} 切换模式会保留当前路线点；点击应用才与路线点一起提交，核对后再确认条件。</Typography>}
      <Alert severity="info" sx={{ mb: 2 }}>按列表顺序经过起点、途经点和终点。停留0分钟表示仅经过，不安排游览、收费或讲解。候选确认后填草稿，点击应用才一次提交全部路线点。</Alert>
      <Alert severity="warning" sx={{ mb: 2 }}>库外地点未核验。该地点由你选定，位置可能变化；确认条件不会提升资料真实性。</Alert>
      {session.error && <Alert severity="error" sx={{ mb: 2 }} action={onReconcile ? <Button sx={controls} disabled={locked} onClick={async () => {
        let read = false; try { read = await onReconcile(); } catch { /* Keep the editor draft and require a successful authoritative read. */ }
        if (mounted.current) { setNotice(read ? '已重新读取条件，本次草稿仍保留，请核对后决定是否应用。' : '重新读取条件失败，已保留本次草稿，请重试后核对服务器结果。'); refresh(); }
      }}>重新读取条件</Button> : undefined}>{session.error}</Alert>}
      {notice && <Alert severity="info" sx={{ mb: 2 }}>{notice}</Alert>}
      <Stack spacing={1} sx={{ mb: 2 }}>
        <Typography variant="subtitle2">当前设点目标：{roleLabel(target.role)} · {target.name || '尚未命名'}</Typography>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          <Button sx={controls} variant={pickMode ? 'contained' : 'outlined'} disabled={locked || !mapReady} onClick={() => { setPickMode(true); session.invalidatePending(); refresh(); }}>地图选点</Button>
          {pickMode && <Button sx={controls} disabled={locked} onClick={() => { setPickMode(false); session.invalidatePending(); refresh(); }}>取消地图选点</Button>}
          <Button sx={controls} disabled={locked || !precise} onClick={() => useMyLocation()}>以我的位置设点</Button>
          <Button sx={controls} disabled={locked || !precise} onClick={() => useMyLocation(true)}>以我的位置为起点</Button>
        </Stack>
        <MapView points={routePoints} height={320} draftPoints={draftPoints} candidate={candidate} pickMode={pickMode}
          pickSessionKey={session.revisionKey} scopeKey={scopeKey} enableLocation location={location} onAvailability={setMapReady}
          onPick={coord => { if (!locked && session.offer({ targetStopId: session.targetStopId, name: '地图选点', coord, source: 'MAP_PICK' }, session.startRequest())) { setNotice(null); refresh(); } }} />
        {!mapReady && <Typography variant="body2">地图取点等待真实底图就绪；搜索、库内列表和手工坐标仍可使用。</Typography>}
        <PlaceSearch key={session.revisionKey} session={session} attractions={attractions} disabled={locked} onCandidate={() => { setNotice(null); refresh(); }} />
        {session.candidate && <Alert severity="info" data-selection-candidate>
          <Stack spacing={1}><Typography>{session.candidate.name} · 将设为{roleLabel(target.role)} · {sourceLabel[session.candidate.source]} · 未核验</Typography>
            <Button sx={controls} variant="contained" disabled={locked} onClick={() => { if (session.confirmCandidate()) { setPickMode(false); setNotice('候选已填入草稿，应用前不会改变条件或已有方案。'); refresh(); } }}>确认候选填入草稿</Button>
          </Stack>
        </Alert>}
      </Stack>
      <Stack spacing={2}>
        {session.draft.map((stop, index) => <Box key={stop.stopId} data-route-stop-index={index} data-route-stop-role={stop.role} data-route-stop-id={stop.stopId}
          draggable={stop.role === 'WAYPOINT' && !locked}
          onDragStart={event => { if (stop.role !== 'WAYPOINT' || locked) return; dragging.current = stop.stopId; event.dataTransfer.setData('text/plain', stop.stopId); event.dataTransfer.effectAllowed = 'move'; }}
          onDragOver={event => { if (stop.role === 'WAYPOINT' && !locked) event.preventDefault(); }}
          onDrop={event => { event.preventDefault(); const id = event.dataTransfer.getData('text/plain') || dragging.current; if (id && session.move(id, stop.stopId)) refresh(); dragging.current = null; }}
          onDragEnd={() => { dragging.current = null; }}
          sx={{ border: '1px solid', borderColor: session.targetStopId === stop.stopId ? 'primary.main' : 'divider', borderRadius: 1, p: 1.5 }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', mb: 1 }}>
            <Typography variant="subtitle2">{roleLabel(stop.role, index)}{stop.role === 'WAYPOINT' ? ' · 可拖动排序' : ''}</Typography>
            <Button sx={controls} disabled={locked} aria-pressed={session.targetStopId === stop.stopId} onClick={() => { session.selectTarget(stop.stopId); setNotice(null); refresh(); }}>选择{roleLabel(stop.role, index)}</Button>
          </Stack>
          <Stack spacing={1} sx={{ '& .MuiInputBase-root': { minHeight: 48 } }}>
            <TextField select SelectProps={{ native: true }} InputLabelProps={{ shrink: true }} size="small" label="选择库内地点" inputProps={{ 'aria-label': '第' + (index + 1) + '行选择库内地点' }}
              value={stop.source === 'LIBRARY' ? stop.attractionId ?? '' : ''} disabled={locked} onChange={event => {
                const owned = attractions.find(item => item.attractionId === event.target.value); if (!owned || locked) return;
                session.selectTarget(stop.stopId); session.offer({ targetStopId: stop.stopId, name: owned.name, coord: { lat: owned.lat, lng: owned.lng }, source: 'LIBRARY', attractionId: owned.attractionId }, session.startRequest());
                session.confirmCandidate(); refresh();
              }}><option value="">手动填写名称与坐标</option>{attractions.map(spot => <option key={spot.attractionId} value={spot.attractionId}>{spot.name}</option>)}</TextField>
            <TextField size="small" label="名称" inputProps={{ 'aria-label': '第' + (index + 1) + '行名称', maxLength: 64 }} value={stop.name} disabled={locked} onChange={event => { session.update(stop.stopId, 'name', event.target.value); refresh(); }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <TextField fullWidth size="small" label="纬度（GCJ02）" inputProps={{ 'aria-label': '第' + (index + 1) + '行纬度', inputMode: 'decimal' }} value={stop.lat} disabled={locked} onChange={event => { session.update(stop.stopId, 'lat', event.target.value); refresh(); }} />
              <TextField fullWidth size="small" label="经度（GCJ02）" inputProps={{ 'aria-label': '第' + (index + 1) + '行经度', inputMode: 'decimal' }} value={stop.lng} disabled={locked} onChange={event => { session.update(stop.stopId, 'lng', event.target.value); refresh(); }} />
              <TextField fullWidth size="small" type="number" label="停留分钟" inputProps={{ 'aria-label': '第' + (index + 1) + '行停留分钟', min: 0, max: 1440, step: 1 }} value={stop.stayMinutes} disabled={locked} onChange={event => { session.update(stop.stopId, 'stayMinutes', event.target.value); refresh(); }} />
            </Stack>
            <TextField size="small" label="备注" inputProps={{ 'aria-label': '第' + (index + 1) + '行备注', maxLength: 256 }} value={stop.note} disabled={locked} onChange={event => { session.update(stop.stopId, 'note', event.target.value); refresh(); }} />
            <Typography variant="body2" color="text.secondary">{stop.source === 'LIBRARY' ? '来自自有景点库；修改名称或坐标后将成为手动地点。' : sourceLabel[stop.source] + ' · 未核验 · 该地点由你选定，位置可能变化。'}</Typography>
            {stop.role === 'WAYPOINT' && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ flexWrap: 'wrap' }}>
              <Button sx={controls} disabled={locked || index === 1} onClick={() => { if (session.move(stop.stopId, session.draft[index - 1]!.stopId)) refresh(); }}>上移</Button>
              <Button sx={controls} disabled={locked || index === session.draft.length - 2} onClick={() => { if (session.move(stop.stopId, session.draft[index + 1]!.stopId)) refresh(); }}>下移</Button>
              <Button sx={controls} color="warning" disabled={locked} onClick={() => { if (session.remove(stop.stopId)) refresh(); }}>删除途经点</Button>
            </Stack>}
          </Stack>
        </Box>)}
        <Button sx={controls} variant="outlined" disabled={locked || session.draft.length >= 7} onClick={() => { if (session.addWaypoint()) refresh(); }}>添加途经点</Button>
      </Stack>
    </DialogContent>
    <DialogActions><Button sx={controls} disabled={locked} onClick={close}>取消</Button><Button sx={controls} variant="contained" disabled={locked || !session.waypointMode} onClick={apply}>应用路线点</Button></DialogActions>
  </Dialog>;
}


