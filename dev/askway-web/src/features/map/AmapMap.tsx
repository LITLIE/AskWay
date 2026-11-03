import { useEffect, useRef } from 'react';
import { Box } from '@mui/material';
import type { HoveredRouteStep, MapPoint, MapRouteLine } from './types';
import { isHighlightedRouteLine, pointLabel, ROUTE_MODE_COLORS, routeLines } from './types';
import RouteLegend from './RouteLegend';

interface AmapMapProps {
  points: MapPoint[];
  height?: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  hoveredStep?: HoveredRouteStep | null;
  onStepHover?: (step: HoveredRouteStep | null) => void;
  /** 加载/渲染失败时回调（用于自动降级）。 */
  onFail: (reason: string) => void;
}

/** 声明高德全局注入对象。 */
declare global {
  interface Window {
    _AMapSecurityConfig?: { securityJsCode?: string };
  }
}

/** 加载超时（毫秒）。 */
const LOAD_TIMEOUT_MS = 9000;

/**
 * AmapMap —— 高德 JS API 2.0 渲染。
 *
 * 接入要点：
 *   - 仅在安全密钥非空时设置 `window._AMapSecurityConfig`（官方推荐写法）
 *   - 加载失败（含 INVALID_USER_SCODE 等）→ onFail → 上层自动降级 CanvasMap
 *   - 仅有道路几何的段用实线，其余为顺序示意虚线
 */
export default function AmapMap({ points, height = 380, onFail, selectedId, onSelect, hoveredStep, onStepHover }: AmapMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<unknown | null>(null);
  const markerContents = useRef<{ id: string; content: HTMLDivElement }[]>([]);
  const selection = useRef(selectedId);
  const selectHandler = useRef(onSelect);
  const routeOverlays = useRef<{ line: MapRouteLine; overlay: { setOptions?: (options: {strokeWeight: number}) => void } }[]>([]);
  const hovered = useRef(hoveredStep);
  const stepHoverHandler = useRef(onStepHover);
  selection.current = selectedId;
  selectHandler.current = onSelect;
  hovered.current = hoveredStep;
  stepHoverHandler.current = onStepHover;

  useEffect(() => {
    let cancelled = false;
    let loadTimer: ReturnType<typeof setTimeout> | undefined;
    let ownedMap: { destroy?: () => void } | null = null;
    const clearDeadline = () => { if (loadTimer !== undefined) clearTimeout(loadTimer); loadTimer = undefined; };
    const handleWindowError = (event: ErrorEvent) => {
      if (!cancelled && /INVALID_USER_SCODE|USER_KEY|INVALID_USER_KEY/i.test(String(event.message))) {
        onFail('高德地图认证失败，请检查地图配置');
      }
    };
    const key = (import.meta.env.VITE_AMAP_JS_KEY as string | undefined)?.trim() ?? '';
    const securityCode = (import.meta.env.VITE_AMAP_SECURITY_CODE as string | undefined)?.trim() ?? '';

    if (!key) {
      onFail('未配置高德 JS Key');
      return;
    }

    // 安全密钥：仅在非空时设置（空值设置反而会触发 INVALID_USER_SCODE）
    if (securityCode) {
      window._AMapSecurityConfig = { securityJsCode: securityCode };
    }
    window.addEventListener('error', handleWindowError);

    const render = async () => {
      try {
        const mod = await import('@amap/amap-jsapi-loader');
        if (cancelled) return;
        const AMapLoader = (mod as unknown as { default: { load: (opts: unknown) => Promise<any> } }).default
          ?? (mod as unknown as { load: (opts: unknown) => Promise<any> });

        let AMap: any;
        try {
          AMap = await Promise.race([
            AMapLoader.load({ key, version: '2.0', plugins: [] }),
            new Promise((_res, rej) => { loadTimer = setTimeout(() => rej(new Error('高德 JS API 加载超时')), LOAD_TIMEOUT_MS); }),
          ]);
        } finally {
          clearDeadline();
        }

        if (cancelled || !containerRef.current) return;

        const center: [number, number] = points.length > 0 ? [points[0]!.lng, points[0]!.lat] : [113.5767, 22.2707];
        const map = new AMap.Map(containerRef.current, {
          zoom: 14,
          center,
          mapStyle: 'amap://styles/whitesmoke',
        });
        mapRef.current = map;
        ownedMap = map;
        markerContents.current = [];
        routeOverlays.current = [];

        const overlays: any[] = [];

        // 途经点标记（含序号）
        for (const p of points) {
          const content = document.createElement('div');
          content.style.cssText =
            'width:24px;height:24px;border-radius:50%;background:#0b6e99;color:#fff;' +
            'display:flex;align-items:center;justify-content:center;font:bold 12px sans-serif;' +
            'border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3);';
          content.textContent = pointLabel(p);
          content.style.background = selection.current === p.id ? '#d77713' : '#0b6e99';
          markerContents.current.push({ id: p.id, content });
          const marker = new AMap.Marker({
              position: [p.lng, p.lat],
              content,
              offset: new AMap.Pixel(-12, -12),
              title: p.name,
            });
          if (p.role === 'attraction') marker.on('click', () => selectHandler.current?.(p.id));
          overlays.push(marker);
        }

        // 逐段连线（估算段虚线）
        for (let i = 1; i < points.length; i++) {
          const a = points[i - 1]!;
          const b = points[i]!;
          for (const line of routeLines(a, b)) {
            const overlay = new AMap.Polyline({
              path: line.points.map(coord => [coord.lng,coord.lat]),
              strokeColor: line.dashed ? '#a86800' : line.mode ? ROUTE_MODE_COLORS[line.mode] : '#0b6e99',
              strokeWeight: isHighlightedRouteLine(line, hovered.current) ? 9 : line.dashed ? 3 : 5,
              strokeStyle: line.dashed ? 'dashed' : 'solid',
              lineJoin: 'round',
            });
            routeOverlays.current.push({ line, overlay });
            if (!line.dashed && line.legSeq != null && line.stepIndexes.length) {
              overlay.on?.('mouseover', () => stepHoverHandler.current?.({legSeq: line.legSeq!, stepIndex: line.stepIndexes[0]!}));
              overlay.on?.('mouseout', () => stepHoverHandler.current?.(null));
            }
            overlays.push(overlay);
            if (line.dashed) {
              const content = document.createElement('div');
              content.textContent = '路线待查询';
              content.style.cssText = 'padding:2px 5px;background:#fff5e3;border:1px solid #a86800;color:#835000;font:11px sans-serif;white-space:nowrap;';
              overlays.push(new AMap.Marker({position: [line.points[0]!.lng,line.points[0]!.lat], content, offset: new AMap.Pixel(4,4)}));
            }
          }
        }

        if (overlays.length > 0) {
          map.add(overlays);
          map.setFitView(overlays, false, [60, 60, 60, 60]);
        }

      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        if (!cancelled) onFail(/超时/.test(reason) ? '高德地图加载超时' : '高德地图加载失败，请稍后重试');
      }
    };

    void render();

    return () => {
      cancelled = true;
      clearDeadline();
      window.removeEventListener('error', handleWindowError);
      ownedMap?.destroy?.();
      if (mapRef.current === ownedMap) {
        mapRef.current = null;
        markerContents.current = [];
        routeOverlays.current = [];
      }
    };
  }, [points, height, onFail]);

  useEffect(() => {
    for (const marker of markerContents.current) {
      marker.content.style.background = selectedId === marker.id ? '#d77713' : '#0b6e99';
    }
  }, [selectedId]);

  useEffect(() => {
    for (const {line, overlay} of routeOverlays.current) overlay.setOptions?.({strokeWeight: isHighlightedRouteLine(line, hoveredStep) ? 9 : line.dashed ? 3 : 5});
  }, [hoveredStep]);

  return (
    <Box>
      <Box
        ref={containerRef}
        aria-label={`行程地图：${points.map((point) => point.name).join('，')}`}
        sx={{ width: '100%', height, borderRadius: 2, overflow: 'hidden', border: '1px solid #dbe4ea', position: 'relative' }}
      />
      <RouteLegend points={points} />
    </Box>
  );
}
