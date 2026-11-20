import { useEffect, useRef } from 'react';
import { Box } from '@mui/material';
import type { HoveredRouteStep, MapPoint } from './types';
import { isHighlightedRouteLine, pointLabel, ROUTE_MODE_COLORS, routeLines } from './types';
import RouteLegend from './RouteLegend';

interface CanvasMapProps {
  points: MapPoint[];
  /** 画布高度（像素）。 */
  height?: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  hoveredStep?: HoveredRouteStep | null;
}

/** 单点坐标投影到画布像素。 */
interface Projected {
  x: number;
  y: number;
}

/**
 * CanvasMap —— 无高德 Key 时的自绘降级地图。
 * 道路几何用实线，其余用顺序示意虚线。纯 Canvas 2D，无外部依赖。
 */
export default function CanvasMap({ points, height = 380, selectedId, onSelect, hoveredStep }: CanvasMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const targets = useRef<({ p: MapPoint } & Projected)[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const draw = () => {
      const cssW = wrap.clientWidth || 640;
      const cssH = height;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = cssW * dpr;
      canvas.height = cssH * dpr;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 背景
      ctx.fillStyle = '#eef3f7';
      ctx.fillRect(0, 0, cssW, cssH);

      // 网格
      ctx.strokeStyle = 'rgba(11,110,153,0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < cssW; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH);
        ctx.stroke();
      }
      for (let y = 0; y < cssH; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
        ctx.stroke();
      }

      if (points.length === 0) {
        ctx.fillStyle = '#78909c';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('暂无途经点', cssW / 2, cssH / 2);
        return;
      }

      // 计算经纬度范围
      const allCoords = points.flatMap((p, index) => [p, ...(index > 0 ? routeLines(points[index - 1]!, p).flatMap(line => line.points) : [])]);
      const lats = allCoords.map((p) => p.lat);
      const lngs = allCoords.map((p) => p.lng);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const pad = 56;
      const spanLat = maxLat - minLat || 0.002;
      const spanLng = maxLng - minLng || 0.002;

      const project = (lat: number, lng: number): Projected => {
        const tx = maxLng === minLng ? 0.5 : (lng - minLng) / spanLng;
        const ty = maxLat === minLat ? 0.5 : (lat - minLat) / spanLat;
        return {
          x: pad + tx * (cssW - pad * 2),
          y: cssH - pad - ty * (cssH - pad * 2), // 纬度向上
        };
      };

      const projected = points.map((p) => ({ p, ...project(p.lat, p.lng) }));
      targets.current = projected;

      // 连线（逐段：估算段虚线）
      for (let i = 1; i < projected.length; i++) {
        const a = projected[i - 1]!;
        const b = projected[i]!;
        for (const line of routeLines(a.p, b.p)) {
        ctx.beginPath();
        ctx.setLineDash(line.dashed ? [7, 6] : []);
        ctx.lineWidth = isHighlightedRouteLine(line, hoveredStep) ? 6 : line.dashed ? 2 : 3;
        ctx.strokeStyle = line.dashed ? '#a86800' : line.mode ? ROUTE_MODE_COLORS[line.mode] : '#0b6e99';
        const coordinates = line.points.map(coord => project(coord.lat, coord.lng));
        coordinates.forEach((coord, index) => { if (index === 0) ctx.moveTo(coord.x, coord.y); else ctx.lineTo(coord.x, coord.y); });
        ctx.stroke();
        if (line.dashed) { ctx.fillStyle = '#835000';ctx.font = '11px sans-serif';ctx.textAlign = 'left';ctx.fillText('路线待查询',coordinates[0]!.x + 5,coordinates[0]!.y + 15); }
        }
      }
      ctx.setLineDash([]);

      // 点 + 序号
      for (const { p, x, y } of projected) {
        ctx.beginPath();
        ctx.arc(x, y, selectedId === p.id ? 16 : 11, 0, Math.PI * 2);
        ctx.fillStyle = selectedId === p.id ? '#d77713' : '#0b6e99';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff';
        ctx.stroke();

        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pointLabel(p), x, y + 0.5);

        // 名称
        ctx.fillStyle = '#1a2027';
        ctx.font = '11px sans-serif';
        ctx.textAlign = x > cssW - 140 ? 'right' : 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(p.name, x > cssW - 140 ? x - 14 : x + 14, y - 8, Math.max(90, cssW / 2 - 25));
      }
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [points, height, selectedId, hoveredStep]);

  return (
    <Box>
      <Box ref={wrapRef} sx={{ width: '100%', borderRadius: 2, overflow: 'hidden', border: '1px solid #dbe4ea' }}>
        <canvas ref={canvasRef} role="img" onClick={event => { const rect = event.currentTarget.getBoundingClientRect(); const hit = targets.current.find(({ p, x, y }) => (p.role === 'attraction' || p.stopId) && Math.hypot(event.clientX - rect.left - x, event.clientY - rect.top - y) < 24); if (hit) onSelect?.(hit.p.id); }} aria-label={`行程顺序示意：${points.map((point) => point.name).join('，')}`} />
      </Box>
      <RouteLegend points={points} />
    </Box>
  );
}
