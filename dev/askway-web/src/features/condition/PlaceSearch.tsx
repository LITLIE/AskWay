import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import type { Attraction } from '../../api/types';
import { searchPlaces } from '../../api/endpoints';
import { PlaceSearchController, searchMessage, type PlaceSearchState } from './place-search-state';
import { candidateFromPoi, type RouteStopEditSession } from './route-stop-selection';

/** Query results live only in this mounted editor; the parent receives a projected candidate. */
export default function PlaceSearch({ session, attractions, disabled, onCandidate }: {
  session: RouteStopEditSession; attractions: Attraction[]; disabled: boolean; onCandidate: () => void;
}) {
  const [state, setState] = useState<PlaceSearchState>({ phase: 'IDLE', query: '', result: null, ticket: null });
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const mounted = useRef(true), ref = useRef<PlaceSearchController | null>(null);
  if (!ref.current) ref.current = new PlaceSearchController({ session,
    search: (keyword, signal) => searchPlaces(keyword, { signal }), onState: next => { if (mounted.current) setState(next); } });
  const controller = ref.current;
  useEffect(() => { mounted.current = true; controller.activate(); return () => { mounted.current = false; controller.dispose(); }; }, [controller]);
  return <Stack spacing={1} aria-label="搜索地点">
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <TextField fullWidth size="small" label="搜索珠海地点" value={state.query} disabled={disabled}
        inputProps={{ maxLength: 64, 'aria-label': '搜索珠海地点' }} sx={{ '& .MuiInputBase-root': { minHeight: 48 } }}
        onCompositionStart={() => controller.compositionStart()} onCompositionEnd={event => controller.compositionEnd((event.target as HTMLInputElement).value)}
        onChange={event => { setSelectionError(null); controller.input(event.target.value); }}
        onKeyDown={event => { if (event.key === 'Enter' && !(event.nativeEvent as KeyboardEvent).isComposing) { event.preventDefault(); controller.searchNow(); } }} />
      <Button variant="outlined" sx={{ minHeight: 48, minWidth: 80, flexShrink: 0 }} disabled={disabled || !state.query.trim() || state.phase === 'COMPOSING'} onClick={() => controller.searchNow()}>搜索</Button>
    </Stack>
    <Alert severity={state.phase === 'ERROR' || state.result?.searchStatus === 'DEGRADED' ? 'warning' : 'info'} role="status">{searchMessage(state)}</Alert>
    {selectionError && <Alert severity="warning">{selectionError}</Alert>}
    {state.result?.items.map((poi, index) => <Button key={index} variant="outlined" disabled={disabled} sx={{ minHeight: 48, justifyContent: 'flex-start', textAlign: 'left' }} onClick={() => {
      if (!state.ticket || !session.matches(state.ticket)) return;
      const candidate = candidateFromPoi(poi, attractions, state.ticket.targetStopId);
      if (!candidate) { setSelectionError('该回退结果无法核对真实库内身份，请从库内列表选择或手动填写。'); return; }
      if (session.offer(candidate, state.ticket)) onCandidate();
    }}><Stack><Typography variant="body2">{poi.name}</Typography><Typography variant="caption">{poi.source === 'amap' ? '在线搜索 · 未核验' : '自有地点库回退'}</Typography></Stack></Button>)}
  </Stack>;
}
