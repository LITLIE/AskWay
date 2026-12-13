import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  AlertTitle,
  Autocomplete,
  Box,
  Button,
  Chip,
  Divider,
  IconButton,
  MenuItem,
  Paper,
  Checkbox,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useAppContext } from '../../state/AppContext';
import { budgetScopeLabel, formatMeters, formatMinutes, formatMoney } from '../../utils/format';
import { fieldLabel, REQUIRED_FIELDS, TRACKED_FIELDS, TRAVEL_MODE_LABELS } from '../../utils/labels';
import { ApiError } from '../../api/client';
import StatusBadge from '../../components/StatusBadge';
import RouteStopEditor from './RouteStopEditor';
import { buildPointsFromPlan } from '../map/types';
import type { Attraction, FieldState, Preference, TravelMode } from '../../api/types';
import { DEFAULT_TRAVEL_MODES, TRAVEL_MODES, TRAVEL_MODE_DETAILS } from '../../api/types';
import { isWaypointMode, WAYPOINT_MODE_LABELS } from '../plan/waypoint-suggestion-state';

/** 值 → 可读文本。 */
function displayValue(pref: Preference, field: string, nameOf: (id: string) => string): string {
  const raw = (pref as unknown as Record<string, unknown>)[field];
  switch (field) {
    case 'mustVisit':
    case 'avoidVisit': {
      const list = (raw as string[]) ?? [];
      return list.length > 0 ? list.map((id) => nameOf(id)).join('、') : '—';
    }
    case 'durationLimit':
      return raw == null ? '—' : formatMinutes(raw as number);
    case 'walkLimit':
      return raw == null ? '—' : formatMeters(raw as number);
    case 'budgetAmount':
      return raw == null ? '—' : formatMoney(raw as number);
    case 'budgetScope':
      return budgetScopeLabel(raw as string | null);
    case 'partySize':
      return raw == null ? '—' : `${raw} 人`;
    case 'petNeed':
      return raw ? '是' : '否';
    case 'allowedModes':
      return ((raw as TravelMode[] | undefined) ?? DEFAULT_TRAVEL_MODES).map((mode) => TRAVEL_MODE_LABELS[mode]).join('、') || '至少选择一种';
    default:
      return raw == null || raw === '' ? '—' : String(raw);
  }
}

/** 单字段编辑控件。 */
function FieldEditor({
  field,
  pref,
  attractions,
  onCommit,
  onCancel,
  busy,
}: {
  field: string;
  pref: Preference;
  attractions: Attraction[];
  onCommit: (value: unknown) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const raw = (pref as unknown as Record<string, unknown>)[field];
  const [draft, setDraft] = useState<unknown>(raw ?? (field === 'allowedModes' ? DEFAULT_TRAVEL_MODES : field === 'petNeed' ? false : ['mustVisit', 'avoidVisit'].includes(field) ? [] : ''));

  const commit = () => {
    let value: unknown = draft;
    if (['durationLimit', 'partySize', 'budgetAmount', 'walkLimit'].includes(field)) {
      const n = Number(draft);
      value = draft === '' || Number.isNaN(n) ? null : n;
    }
    if (field === 'petNeed') value = Boolean(draft);
    onCommit(value);
  };

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1 }}>
      {field === 'tripDate' && (
        <TextField
          type="date"
          size="small"
          fullWidth
          value={(draft as string) ?? ''}
          onChange={(e) => setDraft(e.target.value)}
          InputLabelProps={{ shrink: true }}
          inputProps={{ 'aria-label': fieldLabel(field) }}
        />
      )}
      {field === 'departTime' && (
        <TextField
          type="time"
          size="small"
          fullWidth
          value={(draft as string) ?? ''}
          onChange={(e) => setDraft(e.target.value)}
          InputLabelProps={{ shrink: true }}
          inputProps={{ 'aria-label': fieldLabel(field) }}
        />
      )}
      {['origin', 'destination'].includes(field) && (
        <>
          <TextField
            size="small"
            fullWidth
            value={(draft as string) ?? ''}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={field === 'origin' ? '如：海滨泳场' : '如：野狸岛'}
            inputProps={{ list: `askway-${field}-places`, 'aria-label': fieldLabel(field) }}
            helperText="文字入口的跨端保存仍需景点库起终点；酒店等库外地址仅有文字时只能在线预览。保存库外地点请使用「设置路线点」填写坐标。修改起终点文字会清除已设路线点，需要重新确认。"
          />
          <datalist id={`askway-${field}-places`}>
            {attractions.map((attraction) => <option key={attraction.attractionId} value={attraction.name} />)}
          </datalist>
        </>
      )}
      {['durationLimit', 'partySize', 'budgetAmount', 'walkLimit'].includes(field) && (
        <TextField
          type="number"
          size="small"
          fullWidth
          value={draft === null || draft === undefined ? '' : String(draft)}
          onChange={(e) => setDraft(e.target.value)}
          inputProps={{ 'aria-label': fieldLabel(field) }}
          InputProps={{
            endAdornment: (
              <Typography variant="body2" color="text.secondary">
                {field === 'durationLimit' ? '分钟' : field === 'budgetAmount' ? '元' : field === 'walkLimit' ? '米' : '人'}
              </Typography>
            ),
          }}
        />
      )}
      {field === 'budgetScope' && (
        <TextField select size="small" fullWidth label={fieldLabel(field)} value={(draft as string) ?? ''} onChange={(e) => setDraft(e.target.value)}>
          <MenuItem value="PER_PERSON">每人</MenuItem>
          <MenuItem value="PER_GROUP">整单</MenuItem>
        </TextField>
      )}
      {['mustVisit', 'avoidVisit'].includes(field) && (
        <Autocomplete
          multiple
          size="small"
          fullWidth
          options={attractions}
          getOptionLabel={(o) => o.name}
          isOptionEqualToValue={(a, b) => a.attractionId === b.attractionId}
          value={attractions.filter((a) => ((draft as string[]) ?? []).includes(a.attractionId))}
          onChange={(_e, v) => setDraft(v.map((a) => a.attractionId))}
          renderInput={(params) => <TextField {...params} label={fieldLabel(field)} placeholder="选择景点" />}
        />
      )}
      {field === 'petNeed' && (
        <Switch inputProps={{ 'aria-label': fieldLabel(field) }} checked={Boolean(draft)} onChange={(e) => setDraft(e.target.checked)} />
      )}
      {field === 'allowedModes' && (
        <Box sx={{ flexGrow: 1 }}>
          {TRAVEL_MODES.map((mode) => (
            <Box key={mode}>
            <FormControlLabel label={TRAVEL_MODE_LABELS[mode]} control={
              <Checkbox size="small" checked={(draft as TravelMode[]).includes(mode)} onChange={(_e, checked) => {
                setDraft((current: unknown) => checked ? [...(current as TravelMode[]), mode] : (current as TravelMode[]).filter((m) => m !== mode));
              }} />
            } />
            <Typography variant="body2" color="text.secondary" sx={{ display: 'block', ml: 4 }}>{TRAVEL_MODE_DETAILS[mode].scenario}</Typography>
            </Box>
          ))}
          {(draft as TravelMode[]).length === 0 && <Typography variant="body2" color="error">至少选择一种交通方式</Typography>}
        </Box>
      )}

      <IconButton color="primary" size="small" sx={{ width: 40, height: 40 }} onClick={commit} disabled={busy || (field === 'allowedModes' && (draft as TravelMode[]).length === 0)} aria-label="保存条件">
        <CheckIcon />
      </IconButton>
      <IconButton size="small" sx={{ width: 40, height: 40 }} onClick={onCancel} disabled={busy} aria-label="取消编辑">
        <CloseIcon />
      </IconButton>
    </Box>
  );
}

/**
 * ConditionCard —— 右侧条件卡片：状态徽标 + 字段编辑 + 冲突/缺失提示 + 确认。
 */
export default function ConditionCard({ onRouteEditorVisibility }: { onRouteEditorVisibility?: (open: boolean) => void } = {}) {
  const { condition, conditionError, refreshCondition, attractions, attractionName, saveField, saveRouteStops, confirmCondition, token, busy, itinerary } = useAppContext();
  const [editing, setEditing] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [routeEditorScope, setRouteEditorScope] = useState<string | null>(null);
  const [routeEditorTarget, setRouteEditorTarget] = useState<'ORIGIN' | 'DESTINATION' | undefined>(undefined);
  const scope = `${token ?? ''}:${condition?.preference.prefId ?? ''}`;
  const routeEditorOpen = routeEditorScope === scope;
  useEffect(() => { onRouteEditorVisibility?.(routeEditorOpen); return () => onRouteEditorVisibility?.(false); }, [routeEditorOpen, onRouteEditorVisibility]);
  const currentToken = useRef(token);
  currentToken.current = token;
  useEffect(() => { setEditing(null); setLocalError(null); setRouteEditorScope(null); }, [scope]);

  if (!token) {
    return (
      <Paper variant="outlined" sx={{ p: 3, height: '100%' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          ② 出行条件
        </Typography>
        <Alert severity="info" sx={{ mt: 2 }}>
          登录后可查看与编辑出行条件。
        </Alert>
      </Paper>
    );
  }
  if (!condition) {
    return (
      <Paper variant="outlined" sx={{ p: 3, height: '100%' }}>
        <Typography variant="body2" color="text.secondary">
          {conditionError || '正在加载条件…'}
        </Typography>
        {conditionError && <Button disabled={busy} onClick={() => void refreshCondition()}>重试加载条件</Button>}
      </Paper>
    );
  }

  const { preference, missing, conflicts } = condition;
  const waypointMode = preference.waypointMode === undefined ? 'MANUAL' : preference.waypointMode;
  const conflictFields = new Set(conflicts.flatMap((c) => c.fields));
  const canConfirm = missing.length === 0 && conflicts.length === 0 && preference.status !== 'CONFIRMED';
  const pendingFields = [...TRACKED_FIELDS, 'routeStops', 'waypointMode'].filter((field) => preference.fieldStates[field] === 'PENDING');

  const commit = async (field: string, value: unknown) => {
    setLocalError(null);
    const requestToken = token;
    try {
      const saved = await saveField(field, value);
      if (requestToken !== currentToken.current) return;
      if (saved) setEditing(null);
      else setLocalError('条件未保存，已保留本次编辑，请检查提示后重试。');
    } catch (err) {
      setLocalError(err instanceof ApiError ? err.message : '保存失败');
    }
  };

  return (
    <Paper variant="outlined" sx={{ p: 2, height: '100%', overflowY: 'auto', minWidth: 0, position: 'relative' }}>
      {conditionError && <Alert severity="warning" action={<Button disabled={busy} onClick={() => void refreshCondition()}>重试</Button>}>{conditionError}</Alert>}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
          ② 出行条件
        </Typography>
        <Chip
          size="small"
          color={preference.status === 'CONFIRMED' ? 'success' : 'default'}
          label={preference.status === 'CONFIRMED' ? '已确认' : '草稿'}
        />
      </Box>

      <Button variant="outlined" sx={{ mt: 1.5, minHeight: 48 }} disabled={busy || editing !== null || routeEditorOpen} onClick={() => { setRouteEditorTarget(undefined); setRouteEditorScope(scope); }}>设置路线点</Button>
      {preference.routeStops?.length ? <Stack spacing={0.75} sx={{ mt: 1 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}><Typography variant="body2">路线点</Typography><StatusBadge state={conflictFields.has('routeStops') ? 'CONFLICT' : preference.fieldStates.routeStops ?? 'PENDING'} /><Typography variant="body2">{isWaypointMode(waypointMode) ? WAYPOINT_MODE_LABELS[waypointMode] : '未知途经模式'}</Typography><StatusBadge state={conflictFields.has('waypointMode') ? 'CONFLICT' : preference.fieldStates.waypointMode ?? 'PENDING'} /></Stack>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{preference.routeStops.map(stop => stop.name).join(' → ')}</Typography>
        {preference.fieldNotes?.routeStops && <Typography variant="body2" color="warning.dark">{preference.fieldNotes.routeStops}</Typography>}
      </Stack> : null}
      {routeEditorOpen && <RouteStopEditor key={scope} scopeKey={scope} initialTargetRole={routeEditorTarget} routePoints={itinerary ? buildPointsFromPlan(itinerary.activities, attractions, itinerary) : undefined} onReconcile={refreshCondition} preference={preference} attractions={attractions} busy={busy} onApply={saveRouteStops} onClose={() => setRouteEditorScope(null)} />}

      {conflicts.length > 0 && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          <AlertTitle>条件存在冲突，请先协商调整</AlertTitle>
          <Stack spacing={0.5}>
            {conflicts.map((c) => (
              <Typography key={c.code} variant="body2">
                • {c.message}
              </Typography>
            ))}
          </Stack>
        </Alert>
      )}

      {missing.length > 0 && (
        <Alert severity="info" sx={{ mt: 1.5 }}>
          还需补充硬性字段：{missing.map((f) => fieldLabel(f)).join('、')}
        </Alert>
      )}

      {localError && (
        <Alert severity="error" sx={{ mt: 1.5 }} onClose={() => setLocalError(null)}>
          {localError}
        </Alert>
      )}
      {pendingFields.length > 0 && (
        <Alert severity="warning" sx={{ mt: 1.5 }}>
          以下为暂定值，请核对后确认：{pendingFields.map(fieldLabel).join('、')}。确认按钮会接受卡片中显示的当前值。
        </Alert>
      )}

      <Divider sx={{ my: 1.5 }} />

      <Stack spacing={1}>
        {TRACKED_FIELDS.map((field) => {
          const state: FieldState = conflictFields.has(field) ? 'CONFLICT' : preference.fieldStates[field] ?? 'MISSING';
          const isRequired = (REQUIRED_FIELDS as readonly string[]).includes(field);
          return (
            <Box key={field}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography variant="body2" sx={{ minWidth: 82, color: 'text.secondary' }}>
                  {fieldLabel(field)}
                  {isRequired && <span style={{ color: '#d32f2f' }}> *</span>}
                </Typography>
                <Typography variant="body2" sx={{ flexGrow: 1, fontWeight: 500, minWidth: 0, overflowWrap: 'anywhere' }}>
                  {displayValue(preference, field, attractionName)}
                </Typography>
                <StatusBadge state={state} />
                {editing === field ? null : (
                  <Tooltip title="编辑">
                    <IconButton size="small" sx={{ width: 48, height: 48 }} aria-label={`编辑${fieldLabel(field)}`} onClick={() => { if (preference.routeStops?.length && (field === 'origin' || field === 'destination')) { setRouteEditorTarget(field === 'origin' ? 'ORIGIN' : 'DESTINATION'); setRouteEditorScope(scope); } else setEditing(field); setLocalError(null); }} disabled={busy || editing !== null || routeEditorOpen}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
              </Box>
              {(preference.fieldNotes?.[field] || state === 'PENDING') && (
                <Typography variant="body2" color="warning.dark" sx={{ display: 'block', ml: { sm: '90px' }, mt: 0.25 }}>
                  {preference.fieldNotes?.[field] || '此值由系统暂定，请确认是否符合你的想法。'}
                </Typography>
              )}
              {editing === field && (
                <FieldEditor
                  field={field}
                  pref={preference}
                  attractions={attractions}
                  busy={busy}
                  onCommit={(v) => void commit(field, v)}
                  onCancel={() => setEditing(null)}
                />
              )}
            </Box>
          );
        })}
      </Stack>

      <Box sx={{ position: 'sticky', bottom: -2, bgcolor: 'background.paper', pt: 1, pb: 0.5, mt: 2, borderTop: '1px solid', borderColor: 'divider', zIndex: 1 }}>

      <Tooltip
        title={missing.length > 0 ? `缺失：${missing.map((f) => fieldLabel(f)).join('、')}` : '确认后即可生成行程'}
      >
        <span>
          <Button
            variant="contained"
            fullWidth
            startIcon={<CheckCircleIcon />}
            disabled={!canConfirm || busy || editing !== null || routeEditorOpen}
            onClick={() => void confirmCondition()}
          >
            {preference.status === 'CONFIRMED' ? '已确认' : pendingFields.length > 0 ? '接受暂定值并确认条件' : '确认条件'}
          </Button>
        </span>
      </Tooltip>
      {preference.status === 'CONFIRMED' && (
        <Typography variant="body2" color="success.main" sx={{ display: 'block', mt: 1, textAlign: 'center' }}>
          条件已确认，可在下方生成行程
        </Typography>
      )}
      </Box>
    </Paper>
  );
}
