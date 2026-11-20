import type { MapPoiResponse } from '../../api/types';
import type { RouteStopEditSession, SelectionTicket } from './route-stop-selection';

export interface PlaceSearchState {
  phase: 'IDLE' | 'COMPOSING' | 'WAITING' | 'LOADING' | 'READY' | 'ERROR';
  query: string; result: MapPoiResponse | null; ticket: SelectionTicket | null; reasonCode?: string;
}
const REASONS: Record<string, string> = { UNCONFIGURED: '线上地点搜索未配置', NETWORK_ERROR: '网络连接失败',
  TIMEOUT: '地点搜索超时', RATE_LIMITED: '地点搜索限流，请稍后重试', INVALID_KEY: '地点服务认证失败',
  PARSE_FAILED: '地点结果解析失败', NO_RESULT: '地点服务未返回可用结果' };
export function searchMessage(state: PlaceSearchState): string {
  if (state.phase === 'COMPOSING') return '请先完成中文输入，再搜索地点。';
  if (state.phase === 'LOADING') return '正在搜索地点…';
  if (state.phase === 'WAITING') return '等待输入完成…';
  if (state.phase === 'ERROR') return `${REASONS[state.reasonCode ?? ''] ?? '地点搜索失败'}；可重试或手动选点。`;
  const result = state.result;
  if (!result) return '输入珠海地点关键词，结果仅保留在当前编辑会话。';
  if (result.searchStatus === 'LOCAL') return `当前搜索自有地点库，${result.items.length ? '请选择一项。' : '没有匹配项，可手动选点。'}`;
  if (result.searchStatus === 'DEGRADED') return `${REASONS[result.reasonCode ?? ''] ?? '线上地点搜索失败'}，已回退到自有地点库；${result.items.length ? '请选择库内结果或手动选点。' : '没有库内匹配项，可手动选点。'}`;
  return result.items.length ? '选择一项查看候选，确认后填入草稿。' : '没有找到匹配地点，请更换关键词或手动选点。';
}

/** Timers and I/O are cancellable, while the edit-session ticket is the authority for target/scope. */
export class PlaceSearchController {
  state: PlaceSearchState = { phase: 'IDLE', query: '', result: null, ticket: null };
  private timer: number | null = null;
  private abort: AbortController | null = null;
  private generation = 0;
  private composing = false;
  private disposed = false;
  constructor(private options: {
    session: RouteStopEditSession; search: (keyword: string, signal: AbortSignal) => Promise<MapPoiResponse>;
    onState: (state: PlaceSearchState) => void; schedule?: (callback: () => void, delay: number) => number; clear?: (id: number) => void;
  }) {}
  private publish(state: PlaceSearchState) { this.state = state; if (!this.disposed) this.options.onState(state); }
  private cancel(invalidateExternal = true) {
    this.generation++;
    if (this.timer != null) (this.options.clear ?? (id => clearTimeout(id)))(this.timer);
    this.timer = null; this.abort?.abort(); this.abort = null;
    // A child lifecycle owns only its current search ticket; explicit typing owns a new selection intent.
    if (invalidateExternal || (this.state.ticket && this.options.session.matches(this.state.ticket))) this.options.session.invalidatePending();
  }
  input(query: string) {
    if (this.disposed) return;
    this.cancel();
    this.publish({ phase: this.composing ? 'COMPOSING' : query.trim() ? 'WAITING' : 'IDLE', query, result: null, ticket: null });
    if (this.composing || !query.trim()) return;
    const generation = this.generation;
    this.timer = (this.options.schedule ?? ((callback, delay) => setTimeout(callback, delay)))(() => {
      this.timer = null; if (generation === this.generation && !this.disposed) void this.submit();
    }, 300);
  }
  compositionStart() { this.composing = true; this.input(this.state.query); }
  compositionEnd(query: string) { this.composing = false; this.input(query); }
  searchNow() {
    if (this.disposed || this.composing || !this.state.query.trim()) return;
    const query = this.state.query; this.cancel(); this.state = { ...this.state, query }; void this.submit();
  }
  private async submit() {
    const query = this.state.query.trim(); if (!query || this.disposed || this.composing) return;
    const generation = this.generation, ticket = this.options.session.startRequest(), abort = new AbortController(); this.abort = abort;
    this.publish({ phase: 'LOADING', query: this.state.query, result: null, ticket });
    try {
      const result = await this.options.search(query, abort.signal);
      if (this.disposed || abort.signal.aborted || generation !== this.generation || !this.options.session.matches(ticket)) return;
      if (!result || !Array.isArray(result.items) || !['ONLINE', 'LOCAL', 'DEGRADED'].includes(result.searchStatus)) {
        this.publish({ phase: 'ERROR', query: this.state.query, result: null, ticket: null, reasonCode: 'PARSE_FAILED' }); return;
      }
      this.publish({ phase: 'READY', query: this.state.query, result, ticket });
    } catch (error) {
      if (this.disposed || abort.signal.aborted || generation !== this.generation || !this.options.session.matches(ticket)) return;
      const reasonCode = (error as { code?: number } | null)?.code === 1005 ? 'RATE_LIMITED' : 'NETWORK_ERROR';
      this.publish({ phase: 'ERROR', query: this.state.query, result: null, ticket: null, reasonCode });
    } finally { if (this.abort === abort) this.abort = null; }
  }
  activate() { this.disposed = false; }
  dispose() { this.disposed = true; this.cancel(false); this.state = { phase: 'IDLE', query: '', result: null, ticket: null }; }
}

