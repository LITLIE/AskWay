import { toGcj02 } from '../../utils/coordinates';
export interface LocationSample { lat: number; lng: number; accuracyMeters: number; elapsedMillis: number; system: 'GCJ02' }
function invalidReason(fix: LocationSample, now: number): string | null {
  if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lng) || fix.lat < -90 || fix.lat > 90 || fix.lng < -180 || fix.lng > 180) return '定位坐标无效';
  if (!Number.isFinite(fix.accuracyMeters) || fix.accuracyMeters <= 0) return '定位精度未知';
  if (!Number.isFinite(now) || !Number.isFinite(fix.elapsedMillis) || fix.elapsedMillis <= 0 || fix.elapsedMillis > now) return '定位时间无效';
  return now - fix.elapsedMillis > 30000 ? '定位已过期，等待新位置' : null;
}
export class LocationDisplayGate {
  private last = -Infinity;
  evaluate(fix: LocationSample, now: number): { accepted: boolean; reason: string } {
    const invalid = invalidReason(fix, now);
    if (invalid) return { accepted: false, reason: invalid };
    if (fix.elapsedMillis <= this.last) return { accepted: false, reason: '重复或倒序定位，等待新位置' };
    this.last = fix.elapsedMillis;
    return { accepted: true, reason: fix.accuracyMeters > 50 ? '位置较粗略，可预览但不能精确设点' : '有效定位' };
  }
  reset() { this.last = -Infinity; }
}
export function canSelectLocation(fix: LocationSample | null, now: number): boolean {
  return !!fix && !invalidReason(fix, now) && fix.accuracyMeters <= 50;
}
export function canDisplayLocation(fix: LocationSample | null, now: number): boolean { return !!fix && !invalidReason(fix, now); }
/** Camera decisions are independent of marker updates and contain no audio action. */
export class MapFollowState {
  following = false;
  private visible = true;
  recenter(valid: boolean) { return this.visible && valid; }
  toggle(valid: boolean) { if (!this.visible) return false; this.following = !this.following; return this.following && valid; }
  onFix(valid: boolean) { return this.visible && this.following && valid; }
  programCamera() { /* Programmatic map updates preserve explicit follow intent. */ }
  userGesture() { this.following = false; }
  overview() { this.following = false; }
  pickMode() { this.following = false; }
  setVisible(visible: boolean) { this.visible = visible; this.following = false; }
}
export interface ForegroundLocationState {
  status: 'IDLE' | 'WAITING' | 'ACTIVE' | 'STALE' | 'HIDDEN' | 'ERROR'; message: string; fix: LocationSample | null;
}
export class ForegroundLocationSession {
  state: ForegroundLocationState = { status: 'IDLE', message: '按需获取当前位置；也可手动选点。', fix: null };
  private requested = false;
  private visible = false;
  private closed = false;
  private starting = false;
  private watchId: number | null = null;
  private generation = 0;
  private gate = new LocationDisplayGate();
  private lastNativeTimestamp = -Infinity;
  constructor(private options: {
    scopeKey: string; secure: boolean; supported: boolean;
    nowElapsed: () => number; nowWall: () => number;
    permission: () => Promise<'granted' | 'prompt' | 'denied'>;
    watch: (success: (position: GeolocationPosition) => void, failure: (error: { code: number }) => void) => number;
    clear: (id: number) => void; onState: (state: ForegroundLocationState) => void;
  }) {}
  private publish(state: ForegroundLocationState) { this.state = state; if (!this.closed) this.options.onState(state); }
  private stop() {
    this.generation++; this.starting = false;
    if (this.watchId != null) this.options.clear(this.watchId);
    this.watchId = null; this.gate.reset(); this.lastNativeTimestamp = -Infinity;
  }
  private fail(message: string) {
    this.requested = false; this.stop(); this.publish({ status: 'ERROR', message, fix: null });
  }
  setVisible(visible: boolean) {
    if (this.closed || this.visible === visible) return;
    this.visible = visible;
    if (!visible) { this.stop(); this.publish({ status: 'HIDDEN', message: '页面隐藏，定位已停止。', fix: null }); }
    else if (this.requested) void this.start();
  }
  request() { if (this.closed) return; this.requested = true; if (this.visible) void this.start(); }
  private async start() {
    if (this.closed || !this.visible || !this.requested || this.watchId != null || this.starting) return;
    if (!this.options.supported) { this.fail('浏览器不支持定位，可继续手动选点。'); return; }
    if (!this.options.secure) { this.fail('当前位置需要安全上下文（HTTPS或localhost），可继续手动选点。'); return; }
    this.starting = true; const generation = this.generation;
    this.publish({ status: 'WAITING', message: '等待浏览器许可和新位置，可继续手动选点。', fix: null });
    try {
      const permission = await this.options.permission();
      if (this.closed || !this.visible || generation !== this.generation) return;
      if (permission === 'denied') { this.fail('浏览器已拒绝定位，请在网站权限中修改；可继续手动选点。'); return; }
      const watchId = this.options.watch(position => {
        if (this.closed || !this.visible || generation !== this.generation) return;
        if (!Number.isFinite(position.timestamp) || position.timestamp <= this.lastNativeTimestamp) {
          this.refresh(); this.publish({ ...this.state, message: '重复或倒序定位，等待新位置' }); return;
        }
        const now = this.options.nowElapsed(), age = this.options.nowWall() - position.timestamp;
        const point = toGcj02({ lat: position.coords.latitude, lng: position.coords.longitude, system: 'WGS84' });
        const fix: LocationSample = { lat: point.lat, lng: point.lng, system: 'GCJ02', accuracyMeters: position.coords.accuracy, elapsedMillis: now - age };
        const gate = this.gate.evaluate(fix, now);
        if (!gate.accepted) { this.refresh(); this.publish({ ...this.state, message: gate.reason }); return; }
        this.lastNativeTimestamp = position.timestamp;
        this.publish({ status: 'ACTIVE', message: gate.reason, fix });
      }, error => {
        if (this.closed || !this.visible || generation !== this.generation) return;
        if (error.code === 1) this.fail('浏览器拒绝定位，可继续手动选点。');
        else if (error.code === 2 || error.code === 3) this.publish({ status: 'WAITING', fix: null,
          message: error.code === 3 ? '定位超时，等待下一次有效位置；可继续手动选点。' : '当前位置暂不可用，等待下一次有效位置；可继续手动选点。' });
        else this.fail('无法取得当前位置，可重试或手动选点。');
      });
      if (this.closed || !this.visible || generation !== this.generation) this.options.clear(watchId);
      else this.watchId = watchId;
    } catch {
      if (!this.closed && generation === this.generation) this.fail('无法启动定位，可重试或手动选点。');
    } finally { if (generation === this.generation) this.starting = false; }
  }
  refresh() {
    const fix = this.state.fix;
    if (fix && invalidReason(fix, this.options.nowElapsed())) this.publish({ status: 'STALE', message: '定位已过期，等待新位置；可手动选点。', fix: null });
  }
  currentFix(precise = false): LocationSample | null {
    if (!this.visible || this.closed) return null;
    this.refresh(); const fix = this.state.fix;
    return precise && !canSelectLocation(fix, this.options.nowElapsed()) ? null : fix;
  }
  close() { this.closed = true; this.requested = false; this.stop(); this.state = { status: 'HIDDEN', message: '定位已停止。', fix: null }; }
}
