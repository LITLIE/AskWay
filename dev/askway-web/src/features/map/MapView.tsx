import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Stack } from '@mui/material';
import AmapMap from './AmapMap';
import CanvasMap from './CanvasMap';
import type { HoveredRouteStep, MapPoint } from './types';

interface MapViewProps {
  points: MapPoint[];
  height?: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  hoveredStep?: HoveredRouteStep | null;
  onStepHover?: (step: HoveredRouteStep | null) => void;
}

/** 是否配置了高德 JS Key。 */
function hasAmapKey(): boolean {
  const key = (import.meta.env.VITE_AMAP_JS_KEY as string | undefined)?.trim() ?? '';
  return key.length > 0;
}

/**
 * MapView —— 地图展示入口。
 *
 * 策略：有 `VITE_AMAP_JS_KEY` 时优先用高德 JS API 2.0；
 *       无 Key 或加载失败（如 INVALID_USER_SCODE）自动降级 CanvasMap，并给出可读提示。
 */
export default function MapView({ points, height = 380, selectedId, onSelect, hoveredStep, onStepHover }: MapViewProps) {
  const configured = hasAmapKey();
  const [mode, setMode] = useState<'amap' | 'canvas'>(configured ? 'amap' : 'canvas');
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const handleFail = useCallback((reason: string) => { setFallbackReason(reason); setMode('canvas'); }, []);

  // Key 配置变化时重置模式
  useEffect(() => {
    setMode(configured ? 'amap' : 'canvas');
    setFallbackReason(null);
  }, [configured]);

  return (
    <Box>
      {!configured && <Alert severity="info" sx={{ mb: 1 }}>底图未配置，当前为坐标投影示意。实线仅来自已查询道路片段；路线缺口以虚线和「路线待查询」标记。</Alert>}
      {fallbackReason && (
        <Alert
          severity="warning"
          sx={{ mb: 1 }}
          action={
            configured ? (
              <Button color="inherit" size="small" onClick={() => { setFallbackReason(null); setMode('amap'); }}>
                重试高德
              </Button>
            ) : undefined
          }
        >
          已自动降级为自绘地图：{fallbackReason}。行程数据不受影响。
        </Alert>
      )}

      {mode === 'amap' && configured ? (
        <AmapMap
          points={points}
          height={height}
          onFail={handleFail}
          selectedId={selectedId}
          onSelect={onSelect}
          hoveredStep={hoveredStep}
          onStepHover={onStepHover}
        />
      ) : (
        <CanvasMap points={points} height={height} selectedId={selectedId} onSelect={onSelect} hoveredStep={hoveredStep} />
      )}
      {onSelect && <Stack direction="row" sx={{ gap: 0.5, flexWrap: 'wrap', mt: 1 }}>
        {points.filter(point => point.role === 'attraction').map(point => <Button key={point.id} size="small" variant={selectedId === point.id ? 'contained' : 'outlined'} aria-pressed={selectedId === point.id} onClick={() => onSelect(point.id)}>{point.seq}. {point.name}</Button>)}
      </Stack>}

      {configured && mode === 'canvas' && !fallbackReason && (
        <Stack direction="row" sx={{ mt: 1 }}>
          <Button size="small" onClick={() => setMode('amap')}>
            切换为高德地图
          </Button>
        </Stack>
      )}
    </Box>
  );
}
