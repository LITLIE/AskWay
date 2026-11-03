/** Test evidence without payload diffs, coordinates, provider instruction text or credentials. */
export default async function* safeTestReporter(events) {
  let summary;
  for await (const event of events) {
    if(event.type==='test:pass' && event.data.details?.duration_ms>500)yield `SLOW ${event.data.name}: ${Math.round(event.data.details.duration_ms)}ms\n`;
    if(event.type==='test:fail') {
      yield `FAIL ${event.data.name}\n`;
      const error=event.data.details?.error;
      const stack=String(error?.stack ?? '').split('\n').filter(line=>line.trim().startsWith('at ')).slice(0,2);
      for(const line of stack)yield `${line}\n`;
    }
    if(event.type==='test:summary')summary=event.data;
  }
  if(summary?.counts)yield `${JSON.stringify({tests:summary.counts.tests,passed:summary.counts.passed,failed:summary.counts.failed,
    cancelled:summary.counts.cancelled,skipped:summary.counts.skipped,durationMs:summary.duration_ms})}\n`;
}
