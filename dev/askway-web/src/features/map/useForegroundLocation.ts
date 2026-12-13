import { useEffect, useRef, useState } from 'react';
import { ForegroundLocationSession, type ForegroundLocationState } from './location-state';

/** Lifecycle adapter owns a watch only after user intent, and clears it on document hide or scope exit. */
export function useForegroundLocation(scopeKey: string, enabled = true) {
  const [state, setState] = useState<ForegroundLocationState>({ status: 'IDLE', message: '按需获取当前位置；也可手动选点。', fix: null });
  const session = useRef<ForegroundLocationSession | null>(null);
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || typeof document === 'undefined') return;
    let mounted = true;
    const controller = new ForegroundLocationSession({ scopeKey, secure: window.isSecureContext,
      supported: typeof navigator !== 'undefined' && !!navigator.geolocation, nowElapsed: () => performance.now(), nowWall: () => Date.now(),
      permission: async () => {
        try { return navigator.permissions ? (await navigator.permissions.query({ name: 'geolocation' })).state : 'prompt'; }
        catch { return 'prompt'; }
      },
      watch: (success, failure) => navigator.geolocation.watchPosition(success, failure, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }),
      clear: id => navigator.geolocation.clearWatch(id), onState: next => { if (mounted) setState(next); } });
    session.current = controller;
    const visibility = () => controller.setVisible(!document.hidden);
    const pageHide = () => controller.setVisible(false);
    visibility(); document.addEventListener('visibilitychange', visibility); window.addEventListener('pagehide', pageHide);
    const timer = window.setInterval(() => controller.refresh(), 3000);
    setState(controller.state);
    return () => {
      mounted = false; document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', pageHide);
      window.clearInterval(timer); controller.close(); if (session.current === controller) session.current = null;
    };
  }, [scopeKey, enabled]);
  return { ...state, request: () => session.current?.request(), currentFix: (precise = false) => session.current?.currentFix(precise) ?? null };
}
