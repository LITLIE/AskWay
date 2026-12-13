import { Accordion, AccordionDetails, AccordionSummary, Alert, Chip, Stack, Typography } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import type { Attraction } from '../../api/types';

/** Read-only catalog facts: expanding this panel never touches a personal planning draft. */
export default function AttractionDetails({ attraction }: { attraction: Attraction }) {
  const verified = attraction.verifyStatus === 'VERIFIED';
  return <Accordion variant="outlined" disableGutters elevation={0}>
    <AccordionSummary expandIcon={<ExpandMore />} aria-controls={'attraction-facts-' + attraction.attractionId} id={'attraction-heading-' + attraction.attractionId}>
      <Typography>查看{attraction.name}景点资料</Typography>
    </AccordionSummary>
    <AccordionDetails>
      <Stack spacing={1.5}>
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>
          {attraction.type && <Chip size="small" label={attraction.type} />}
          <Chip size="small" variant="outlined" label={verified ? '目录标记：已核验' : '目录资料：未核验'} />
        </Stack>
        <Alert severity="info">这里展示目录参考资料，不是实时营业或收费查询。{verified ? '已有核验标记不保证今天的现场安排不变。' : '开放、收费和入口尚未完成现场核验。'}请出发前向场馆或现场确认。</Alert>
        <Typography variant="body2">{attraction.safetyNote || '暂无更多现场说明，请留意现场提示。'}</Typography>
        <Typography variant="body2">开放参考{!verified || attraction.openInfo.state === 'UNKNOWN' ? '（未核验）' : '（目录记录）'}：{attraction.openInfo.text || '暂无开放资料'}</Typography>
        <Typography variant="body2">收费参考{!verified || attraction.feeInfo.state === 'UNKNOWN' ? '（未核验）' : '（目录记录）'}：{attraction.feeInfo.text || '暂无收费资料，未知费用不代表免费'}</Typography>
        <Typography variant="body2" color="text.secondary">目录参考位置：{attraction.lat.toFixed(6)}, {attraction.lng.toFixed(6)}（GCJ-02）。参考位置不保证是可通行入口。</Typography>
        <Typography variant="subtitle2">景点资料来源</Typography>
        {attraction.sourceRefs.length ? attraction.sourceRefs.map((source, index) => <Typography key={index} variant="body2" sx={{ overflowWrap: 'anywhere' }}>
          {/^https?:\/\//i.test(source) ? <a href={source} target="_blank" rel="noopener noreferrer">{source}</a> : source}
        </Typography>) : <Typography variant="body2" color="text.secondary">目录尚未补充可核对来源。</Typography>}
      </Stack>
    </AccordionDetails>
  </Accordion>;
}

