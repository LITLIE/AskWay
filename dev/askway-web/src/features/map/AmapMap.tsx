import { useEffect, useRef, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import type { Coord } from '../../api/types';
import type { LocationSample } from './location-state';
import type { HoveredRouteStep, MapPoint, MapRouteLine } from './types';
import { isHighlightedRouteLine, pointLabel, ROUTE_MODE_COLORS, routeLines } from './types';
import RouteLegend from './RouteLegend';

export interface AlongMapPoint extends Coord {id:string;name:string;color:string;symbol:string}
export interface DraftMapPoint { stopId: string; name: string; role: string; coord: Coord }
export interface MapCandidate extends Coord { name: string }
export interface CameraRequest extends Coord { seq: number }
interface AmapMapProps {
  poiScopeKey?:string;poiGroups?:(zoom:number)=>AlongMapPoint[][]; selectedPoiId?:string|null; onPoiSelect?:(id:string)=>void;
  points: MapPoint[]; height?: number; selectedId?: string | null; onSelect?: (id: string) => void;
  hoveredStep?: HoveredRouteStep | null; onStepHover?: (step: HoveredRouteStep | null) => void;
  onFail: (reason: string) => void; draftPoints?: DraftMapPoint[];
  candidate?: MapCandidate | null; position?: LocationSample | null; pickMode?: boolean;
  pickSessionKey?: string; onPick?: (coord: Coord) => void; onUserGesture?: () => void;
  cameraRequest?: CameraRequest | null; overviewRequest?: number; onReady?: () => void;
}
declare global { interface Window { _AMapSecurityConfig?: { securityJsCode?: string } } }
const LOAD_TIMEOUT_MS = 9000;
const valid = (p: Coord) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && p.lat >= -90 && p.lat <= 90 && p.lng >= -180 && p.lng <= 180;

/** One SDK lifecycle, independent route/draft/candidate/position layers, and explicit camera requests. */
export default function AmapMap(props: AmapMapProps) {
  const { points, height = 380, selectedId, hoveredStep } = props;
  const [cluster,setCluster]=useState<{members:AlongMapPoint[];scope:string|undefined;source:AmapMapProps['poiGroups']}|null>(null);
  const visibleCluster=cluster&&cluster.scope===props.poiScopeKey&&cluster.source===props.poiGroups?cluster:null;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null), sdkRef = useRef<any>(null), latest = useRef(props);
  latest.current = props;
  const routeKey = useRef<string | null>(null), routeLayer = useRef<any[]>([]), fitted = useRef(false);
  const markerContents = useRef<{ id: string; content: HTMLDivElement }[]>([]);
  const routeOverlays = useRef<{ line: MapRouteLine; overlay: any }[]>([]);
  const draftLayer = useRef(new Map<string, { marker: any; content: HTMLDivElement }>());
  const candidateLayer = useRef<{ marker: any; content: HTMLDivElement } | null>(null);
  const positionLayer = useRef<{ marker: any; circle: any } | null>(null);
  const poiLayer=useRef<any[]>([]),poiKey=useRef('');
  const cameraSeq = useRef<number | null>(null), overviewSeq = useRef<number | undefined>(undefined);
  const programCamera = useRef(false);
  const sync = useRef<{ route: () => void; draft: () => void; candidate: () => void; position: () => void; pois: () => void; camera: () => void; cursor: () => void } | null>(null);
  const remove = (objects: any[]) => {
    if (!objects.length) return;
    if (mapRef.current?.remove) mapRef.current.remove(objects); else objects.forEach(object => object.setMap?.(null));
  };
  const content = (label: string, color: string, size = 24) => {
    const element = document.createElement('div');
    element.style.cssText = 'width:' + size + 'px;height:' + size + 'px;border-radius:50%;background:' + color +
      ';color:#fff;display:flex;align-items:center;justify-content:center;font:bold 12px sans-serif;' +
      'border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3);';
    element.textContent = label;
    element.setAttribute?.('data-route-map-marker', 'true');
    return element;
  };
  sync.current = {
    route() {
      const map = mapRef.current, AMap = sdkRef.current;
      if (!map || !AMap) return;
      const current = latest.current, key = JSON.stringify(current.points);
      if (routeKey.current === key) return;
      remove(routeLayer.current); routeLayer.current = []; markerContents.current = []; routeOverlays.current = [];
      routeKey.current = key;
      const overlays: any[] = [];
      for (const p of current.points) {
        const node = content(pointLabel(p), current.selectedId === p.id ? '#d77713' : '#0b6e99');
        markerContents.current.push({ id: p.id, content: node });
        const marker = new AMap.Marker({ position: [p.lng, p.lat], content: node, offset: new AMap.Pixel(-12, -12), title: p.name, bubble: false });
        if (p.role === 'attraction' || p.stopId) marker.on('click', (event: any) => { event?.originEvent?.stopPropagation?.(); latest.current.onSelect?.(p.id); });
        overlays.push(marker);
      }
      for (let i = 1; i < current.points.length; i++) {
        for (const line of routeLines(current.points[i - 1]!, current.points[i]!)) {
          const overlay = new AMap.Polyline({ path: line.points.map(coord => [coord.lng, coord.lat]),
            strokeColor: line.dashed ? '#a86800' : line.mode ? ROUTE_MODE_COLORS[line.mode] : '#0b6e99',
            strokeWeight: isHighlightedRouteLine(line, current.hoveredStep) ? 9 : line.dashed ? 3 : 5,
            strokeStyle: line.dashed ? 'dashed' : 'solid', lineJoin: 'round' });
          routeOverlays.current.push({ line, overlay });
          if (!line.dashed && line.legSeq != null && line.stepIndexes.length) {
            overlay.on?.('mouseover', () => latest.current.onStepHover?.({ legSeq: line.legSeq!, stepIndex: line.stepIndexes[0]! }));
            overlay.on?.('mouseout', () => latest.current.onStepHover?.(null));
          }
          overlays.push(overlay);
          if (line.dashed) {
            const node = document.createElement('div');
            node.textContent = '路线待查询';
            node.style.cssText = 'padding:2px 5px;background:#fff5e3;border:1px solid #a86800;color:#835000;font:11px sans-serif;white-space:nowrap;';
            overlays.push(new AMap.Marker({ position: [line.points[0]!.lng, line.points[0]!.lat], content: node, offset: new AMap.Pixel(4, 4), bubble: false }));
          }
        }
      }
      routeLayer.current = overlays;
      if (overlays.length) {
        map.add(overlays);
        if (!fitted.current) { programCamera.current = true; try { map.setFitView(overlays, false, [60, 60, 60, 60]); fitted.current = true; } finally { programCamera.current = false; } }
      }
    },
    draft() {
      const map = mapRef.current, AMap = sdkRef.current; if (!map || !AMap) return;
      const current = (latest.current.draftPoints ?? []).filter(point => valid(point.coord)), ids = new Set(current.map(point => point.stopId));
      for (const [id, old] of draftLayer.current) if (!ids.has(id)) { remove([old.marker]); draftLayer.current.delete(id); }
      current.forEach((point, index) => {
        let layer = draftLayer.current.get(point.stopId);
        if (!layer) {
          const node = content(point.role === 'ORIGIN' ? '起' : point.role === 'DESTINATION' ? '终' : String(index), '#7a5bb8');
          const marker = new AMap.Marker({ position: [point.coord.lng, point.coord.lat], title: point.name, content: node, offset: new AMap.Pixel(-12, -12), bubble: false });
          layer = { marker, content: node }; draftLayer.current.set(point.stopId, layer); map.add(marker);
        } else layer.marker.setPosition?.([point.coord.lng, point.coord.lat]);
        layer.marker.setTitle?.(point.name);
        layer.content.textContent = point.role === 'ORIGIN' ? '起' : point.role === 'DESTINATION' ? '终' : String(index);
      });
    },
    candidate() {
      const map = mapRef.current, AMap = sdkRef.current; if (!map || !AMap) return;
      const point = latest.current.candidate;
      if (!point || !valid(point)) { if (candidateLayer.current) remove([candidateLayer.current.marker]); candidateLayer.current = null; return; }
      if (!candidateLayer.current) {
        const node = content('候', '#d77713', 28);
        const marker = new AMap.Marker({ position: [point.lng, point.lat], title: point.name, content: node, offset: new AMap.Pixel(-14, -14), bubble: false });
        candidateLayer.current = { marker, content: node }; map.add(marker);
      } else { candidateLayer.current.marker.setPosition?.([point.lng, point.lat]); candidateLayer.current.marker.setTitle?.(point.name); }
    },
    position() {
      const map = mapRef.current, AMap = sdkRef.current; if (!map || !AMap) return;
      const fix = latest.current.position;
      if (!fix || !valid(fix) || !Number.isFinite(fix.accuracyMeters) || fix.accuracyMeters <= 0) {
        if (positionLayer.current) remove([positionLayer.current.marker, positionLayer.current.circle]); positionLayer.current = null; return;
      }
      const center = [fix.lng, fix.lat];
      if (!positionLayer.current) {
        const marker = new AMap.Marker({ position: center, content: content('', '#1677ff', 16), offset: new AMap.Pixel(-8, -8), title: '当前位置', bubble: false, zIndex: 150 });
        const circle = new AMap.Circle({ center, radius: fix.accuracyMeters, strokeColor: '#1677ff', strokeOpacity: .6, strokeWeight: 1, fillColor: '#1677ff', fillOpacity: .16, zIndex: 100 });
        positionLayer.current = { marker, circle }; map.add([circle, marker]);
      } else { positionLayer.current.marker.setPosition?.(center); positionLayer.current.circle.setCenter?.(center); positionLayer.current.circle.setRadius?.(fix.accuracyMeters); }
    },
    pois() {
      const map=mapRef.current,AMap=sdkRef.current;if(!map||!AMap)return;
      const groups=latest.current.poiGroups?.(map.getZoom?.()??14)??[];
      const key=JSON.stringify([groups,latest.current.selectedPoiId,latest.current.poiScopeKey]);if(poiKey.current===key)return;
      poiKey.current=key;remove(poiLayer.current);poiLayer.current=[];
      for(const group of groups){
        const point=group.find(p=>p.id===latest.current.selectedPoiId)??group[0];if(!point)continue;
        const node=document.createElement('div');
        node.textContent=group.length>1?String(group.length):point.symbol;
        node.style.cssText='width:48px;height:48px;display:flex;align-items:center;justify-content:center;border-radius:12px;color:#fff;font:bold 16px sans-serif;border:3px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,.3);background:'+ (group.some(p=>p.id===latest.current.selectedPoiId)?'#7438b8':point.color);
        node.setAttribute?.('data-poi-map-marker','true');node.setAttribute?.('data-route-map-marker','true');node.setAttribute?.('role','button');node.setAttribute?.('aria-label',group.length>1?'沿途地点聚合 '+group.length+' 个：'+group.map(p=>p.name).join('、'):point.name);node.setAttribute?.('tabindex','0');
        const ownerScope=latest.current.poiScopeKey,ownerSource=latest.current.poiGroups;
        const choose=(event:any)=>{
          event?.stopPropagation?.();event?.originEvent?.stopPropagation?.();
          if(ownerScope!==latest.current.poiScopeKey||ownerSource!==latest.current.poiGroups)return;
          if(group.length>1)setCluster({members:group.map(p=>({id:p.id,name:p.name,lat:p.lat,lng:p.lng,color:p.color,symbol:p.symbol})),scope:ownerScope,source:ownerSource});
          else{setCluster(null);latest.current.onPoiSelect?.(point.id);}
        };
        node.addEventListener?.('keydown',(event:KeyboardEvent)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();choose(event);}});
        const marker=new AMap.Marker({position:[point.lng,point.lat],content:node,offset:new AMap.Pixel(-24,-24),title:group.map(p=>p.name).join('、'),bubble:false,zIndex:130});marker.on('click',choose);poiLayer.current.push(marker);
      }
      if(poiLayer.current.length)map.add(poiLayer.current);
    },
    camera() {
      const map = mapRef.current; if (!map) return;
      const request = latest.current.cameraRequest;
      if (request && request.seq !== cameraSeq.current && valid(request)) {
        cameraSeq.current = request.seq; programCamera.current = true;
        try { map.setCenter?.([request.lng, request.lat], true); } finally { programCamera.current = false; }
      }
      const overview = latest.current.overviewRequest;
      if (overview !== undefined && overview !== overviewSeq.current) {
        overviewSeq.current = overview;
        const visibleRoute = routeLayer.current.length ? routeLayer.current : [...draftLayer.current.values()].map(layer => layer.marker);
        if (overview > 0 && visibleRoute.length) { programCamera.current = true; try { map.setFitView(visibleRoute, false, [60, 60, 60, 60]); } finally { programCamera.current = false; } }
      }
    },
    cursor() { mapRef.current?.setDefaultCursor?.(latest.current.pickMode ? 'crosshair' : 'default'); },
  };

  useEffect(() => {
    let cancelled = false, ownedMap: any = null, loadTimer: ReturnType<typeof setTimeout> | undefined;
    let longTimer: ReturnType<typeof setTimeout> | undefined, lastTouch = -Infinity;
    const pointers = new Map<number, { x: number; y: number }>();
    const domCleanups: (() => void)[] = [], mapCleanups: (() => void)[] = [];
    const clearLong = () => { if (longTimer !== undefined) clearTimeout(longTimer); longTimer = undefined; };
    const clearDeadline = () => { if (loadTimer !== undefined) clearTimeout(loadTimer); loadTimer = undefined; };
    const handleWindowError = (event: ErrorEvent) => { if (!cancelled && /INVALID_USER_SCODE|USER_KEY|INVALID_USER_KEY/i.test(String(event.message))) latest.current.onFail('高德地图认证失败，请检查地图配置'); };
    const key = (import.meta.env.VITE_AMAP_JS_KEY as string | undefined)?.trim() ?? '';
    const securityCode = (import.meta.env.VITE_AMAP_SECURITY_CODE as string | undefined)?.trim() ?? '';
    if (!key) { latest.current.onFail('未配置高德 JS Key'); return; }
    if (securityCode) window._AMapSecurityConfig = { securityJsCode: securityCode };
    window.addEventListener('error', handleWindowError);
    void (async () => {
      try {
        const mod = await import('@amap/amap-jsapi-loader'); if (cancelled) return;
        const loader = (mod as any).default ?? mod;
        let AMap: any;
        try { AMap = await Promise.race([loader.load({ key, version: '2.0', plugins: [] }),
          new Promise((_yes, no) => { loadTimer = setTimeout(() => no(new Error('加载超时')), LOAD_TIMEOUT_MS); })]); }
        finally { clearDeadline(); }
        if (cancelled || !containerRef.current) return;
        const first = latest.current.points[0];
        const map = new AMap.Map(containerRef.current, { zoom: 14, center: first ? [first.lng, first.lat] : [113.575, 22.27], mapStyle: 'amap://styles/whitesmoke' });
        ownedMap = map; mapRef.current = map; sdkRef.current = AMap; routeKey.current = null; fitted.current = false;
        const pick = (lnglat: any) => {
          const coord = { lat: typeof lnglat?.getLat === 'function' ? lnglat.getLat() : lnglat?.lat, lng: typeof lnglat?.getLng === 'function' ? lnglat.getLng() : lnglat?.lng };
          if (latest.current.pickMode && valid(coord)) latest.current.onPick?.(coord);
        };
        const bindMap = (type: string, handler: (event: any) => void) => { map.on(type, handler); mapCleanups.push(() => map.off?.(type, handler)); };
        bindMap('zoomend',()=>sync.current?.pois());
        bindMap('click', event => { if (Date.now() - lastTouch > 700 && event?.originEvent?.pointerType !== 'touch' && event?.originalEvent?.pointerType !== 'touch') pick(event.lnglat); });
        const gesture = (event: any) => { if (!programCamera.current && (pointers.size > 0 || event?.originEvent || event?.originalEvent)) { clearLong(); latest.current.onUserGesture?.(); } };
        for (const type of ['dragstart', 'zoomstart', 'rotatestart']) bindMap(type, gesture);
        const element = containerRef.current;
        const bindDom = (type: string, handler: EventListener) => { element.addEventListener?.(type, handler, { passive: true }); domCleanups.push(() => element.removeEventListener?.(type, handler)); };
        bindDom('pointerdown', ((event: PointerEvent) => {
          pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
          if (pointers.size > 1) { clearLong(); latest.current.onUserGesture?.(); return; }
          if (event.pointerType !== 'touch' || !latest.current.pickMode || (event.target as Element)?.closest?.('[data-route-map-marker]')) return;
          lastTouch = Date.now(); const sessionKey = latest.current.pickSessionKey;
          clearLong(); longTimer = setTimeout(() => {
            longTimer = undefined; if (cancelled || pointers.size !== 1 || sessionKey !== latest.current.pickSessionKey || !latest.current.pickMode) return;
            const rect = element.getBoundingClientRect();
            pick(map.containerToLngLat?.(new AMap.Pixel(event.clientX - rect.left, event.clientY - rect.top)));
          }, 600);
        }) as EventListener);
        bindDom('pointermove', ((event: PointerEvent) => {
          const start = pointers.get(event.pointerId);
          if (start && Math.hypot(start.x - event.clientX, start.y - event.clientY) > 8) { clearLong(); latest.current.onUserGesture?.(); }
        }) as EventListener);
        const end = ((event: PointerEvent) => { clearLong(); pointers.delete(event.pointerId); if (event.pointerType === 'touch') lastTouch = Date.now(); }) as EventListener;
        bindDom('pointerup', end); bindDom('pointercancel', end);
        bindDom('wheel', (() => { clearLong(); latest.current.onUserGesture?.(); }) as EventListener);
        bindDom('keydown', ((event: KeyboardEvent) => { if (/^(Arrow|Page)|^[+-]$/.test(event.key)) latest.current.onUserGesture?.(); }) as EventListener);
        sync.current?.route(); sync.current?.draft(); sync.current?.candidate(); sync.current?.position(); sync.current?.pois(); sync.current?.camera(); sync.current?.cursor(); latest.current.onReady?.();
      } catch (error) { if (!cancelled) latest.current.onFail(error instanceof Error && /超时/.test(error.message) ? '高德地图加载超时' : '高德地图加载失败，请稍后重试'); }
    })();
    return () => {
      cancelled = true; clearDeadline(); clearLong(); domCleanups.forEach(clean => clean()); mapCleanups.forEach(clean => clean());
      window.removeEventListener('error', handleWindowError); ownedMap?.destroy?.();
      if (mapRef.current === ownedMap) { mapRef.current = null; sdkRef.current = null; routeLayer.current = []; markerContents.current = []; routeOverlays.current = []; draftLayer.current.clear(); candidateLayer.current = null; positionLayer.current = null; poiLayer.current=[];poiKey.current=''; }
    };
  }, []);
  useEffect(() => { setCluster(null); }, [props.poiGroups,props.poiScopeKey,props.pickMode]);
  useEffect(() => { sync.current?.route(); }, [points]);
  useEffect(() => { mapRef.current?.resize?.(); }, [height]);
  useEffect(() => { sync.current?.draft(); }, [props.draftPoints]);
  useEffect(() => { sync.current?.candidate(); }, [props.candidate]);
  useEffect(() => { sync.current?.position(); }, [props.position]);
  useEffect(() => { sync.current?.pois(); }, [props.poiGroups,props.selectedPoiId,props.poiScopeKey]);
  useEffect(() => { sync.current?.camera(); }, [props.cameraRequest, props.overviewRequest]);
  useEffect(() => { sync.current?.cursor(); }, [props.pickMode]);
  useEffect(() => { for (const marker of markerContents.current) marker.content.style.background = selectedId === marker.id ? '#d77713' : '#0b6e99'; }, [selectedId]);
  useEffect(() => { for (const { line, overlay } of routeOverlays.current) overlay.setOptions?.({ strokeWeight: isHighlightedRouteLine(line, hoveredStep) ? 9 : line.dashed ? 3 : 5 }); }, [hoveredStep]);
  return <Box><Box ref={containerRef} aria-label={'行程地图：' + points.map(point => point.name).join('，')}
    sx={{ width: '100%', height, borderRadius: 2, overflow: 'hidden', border: '1px solid #dbe4ea', position: 'relative' }} /><RouteLegend points={points} />
    <Dialog open={!!visibleCluster} onClose={()=>setCluster(null)} fullWidth maxWidth="xs" aria-labelledby="poi-cluster-title" data-testid="poi-cluster-dialog">
      <DialogTitle id="poi-cluster-title">沿途地点（{visibleCluster?.members.length??0}）</DialogTitle>
      <DialogContent dividers><Stack spacing={1}>{visibleCluster?.members.map((member,index)=><Button key={member.id} autoFocus={index===0} data-testid="poi-cluster-member" sx={{minHeight:48,minWidth:48,width:'100%',textAlign:'left',justifyContent:'flex-start',overflowWrap:'anywhere'}} onClick={()=>{
        if(!cluster||cluster.scope!==latest.current.poiScopeKey||cluster.source!==latest.current.poiGroups)return;
        latest.current.onPoiSelect?.(member.id);setCluster(null);
      }}>{member.symbol} · {member.name}</Button>)}</Stack></DialogContent>
      <DialogActions><Button sx={{minHeight:48,minWidth:48}} onClick={()=>setCluster(null)}>关闭地点列表</Button></DialogActions>
    </Dialog>
  </Box>;
}
