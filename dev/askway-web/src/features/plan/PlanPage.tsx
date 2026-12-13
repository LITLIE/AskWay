import { useEffect, useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import DialogPanel from '../dialog/DialogPanel';
import ConditionCard from '../condition/ConditionCard';
import ItineraryPanel from '../itinerary/ItineraryPanel';
import { useAppContext } from '../../state/AppContext';
import WaypointSuggestionPanel from './WaypointSuggestionPanel';

/** Planning inputs stay available while the route becomes the main workspace. */
export default function PlanPage() {
  const { user, busy, sending, startNewJourney, condition, itinerary, savedReceipt, planDirty, adoptionUncertain, undoUncertain, saveUncertain } = useAppContext();
  const [newOpen,setNewOpen]=useState(false);
  const [inputsOpen, setInputsOpen] = useState(true);
  const [routeEditorOpen, setRouteEditorOpen] = useState(false);
  const hasPlan = Boolean(itinerary);
  useEffect(() => { setInputsOpen(!hasPlan); }, [hasPlan]);
  const confirmed = condition?.preference.status === 'CONFIRMED';
  const pref = condition?.preference;
  return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
    <Dialog open={newOpen} onClose={()=>{if(!busy)setNewOpen(false)}}><DialogTitle>开始新的旅行</DialogTitle><DialogContent><Typography>新的旅行会使用空白条件和对话草稿。当前未保存的方案与输入将被清空，已经保存的旅行仍可在“行程”中查看。请先保存想保留的安排。</Typography></DialogContent><DialogActions><Button disabled={busy} onClick={()=>setNewOpen(false)}>保留当前草稿</Button><Button variant="contained" disabled={busy||sending||adoptionUncertain||undoUncertain||saveUncertain} onClick={async()=>{if(await startNewJourney())setNewOpen(false)}}>确认新建旅行</Button></DialogActions></Dialog>
    <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1.5, py: 1 }}>
      <Box><Typography variant="overline" color="primary.main" sx={{ letterSpacing: 2 }}>ASKWAY · 珠海出行规划</Typography><Typography variant="h5">{hasPlan ? '把今天的路线安排好' : '从一个想法，到一条好路线'}</Typography><Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{hasPlan ? '在地图与行程间核对路线，调整后保存，带到手机继续。' : '说出时间、地点和同行人，一起核对条件，再生成适合你的行程。'}</Typography></Box>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}><Chip size="small" color={confirmed ? 'success' : 'default'} variant="outlined" label={confirmed ? '条件已确认' : '等待核对条件'} />{hasPlan && <Chip size="small" color={planDirty || adoptionUncertain || undoUncertain || saveUncertain ? 'warning' : 'primary'} label={adoptionUncertain ? '采用结果待确认' : undoUncertain ? '撤销结果待确认' : saveUncertain ? '保存结果待确认' : savedReceipt && !planDirty ? `当前方案已保存 V${savedReceipt.versionNo}` : '当前方案未保存'} />}{user&&<Button disabled={busy||sending} onClick={()=>setNewOpen(true)}>新的旅行</Button>}</Stack>
    </Box>
    {!hasPlan&&<Typography variant="body2" color="text.secondary">描述想法 → 核对条件 → 生成路线 → 保存行程</Typography>}
    <Accordion expanded={inputsOpen} onChange={(_event, open) => setInputsOpen(open)} disableGutters variant="outlined" sx={{ '&:before': { display: 'none' }, borderRadius: '12px !important', overflow: 'hidden' }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}><Box sx={{ minWidth: 0 }}><Typography variant="subtitle2">{hasPlan ? '调整出行条件与对话' : '① 说出想法，② 核对条件'}</Typography><Typography variant="caption" color="text.secondary">{pref?.origin ? `${pref.origin} → ${pref.destination ?? '待定终点'} · ${pref.tripDate ?? '日期待定'} ${pref.departTime ?? ''} · ${pref.partySize ?? '—'} 人` : '支持自然语言商讨，也可以直接编辑每一项条件'}</Typography></Box></AccordionSummary>
      <AccordionDetails sx={{ p: { xs: 1, md: 2 }, pt: 0 }}><Grid container spacing={2}><Grid item xs={12} md={6} sx={{ height: { xs: '26.25rem', md: '32.5rem' } }}><DialogPanel key={condition?.preference.prefId??'guest'}/></Grid><Grid item xs={12} md={6} sx={{ height: { xs: 'auto', md: '32.5rem' }, maxHeight: { xs: '45rem', md: '32.5rem' } }}><ConditionCard onRouteEditorVisibility={setRouteEditorOpen} /></Grid></Grid></AccordionDetails>
    </Accordion>
    <ItineraryPanel locationSuspended={routeEditorOpen} />
    <WaypointSuggestionPanel />
  </Box>;
}
