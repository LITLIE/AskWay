/**
 * state/AppContext.tsx —— 全局状态（会话 / 条件 / 对话 / 行程 / 版本）
 *
 * 职责：
 *   - 维护登录态（token + 用户）与后端连接状态
 *   - 承载「商讨条件 → 生成行程 → 调整重算 → 保存版本」全流程状态
 *   - 统一错误处理：将后端错误码映射为中文可读提示，鉴权失败自动登出
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as apiEndpoints from '../api/endpoints';
import { ApiError, ErrorCode, getToken, isAuthError, isPlanPayloadError, setToken } from '../api/client';
import { tripSaveBlockReason } from '../utils/tripSave';
import type {
  Attraction,
  ChatMessage,
  ConditionView,
  Itinerary,
  RecomputeResult,
  SaveResult,
  TripDetail,
  TripVersion,
  User,
} from '../api/types';

/** 连接状态。 */
type BackendStatus = 'unknown' | 'up' | 'down';

/** Context 暴露的接口。 */
interface AppContextValue {
  // —— 连接 ——
  backend: BackendStatus;
  mapProvider: string;
  modelAvailable: boolean;
  // —— 会话 ——
  token: string | null;
  user: User | null;
  authOpen: boolean;
  openAuth: () => void;
  closeAuth: () => void;
  doLogin: (account: string, password: string) => Promise<void>;
  doRegister: (account: string, password: string, nickname: string) => Promise<void>;
  logout: () => void;
  // —— 内容 ——
  attractions: Attraction[];
  attractionName: (id: string) => string;
  // —— 条件 / 对话 ——
  condition: ConditionView | null;
  messages: ChatMessage[];
  // —— 规划 ——
  itinerary: Itinerary | null;
  lastChanges: string[] | null;
  // —— 行程版本 ——
  savedTrip: TripDetail | null;
  latestTrip: TripDetail | null;
  versions: TripVersion[];
  // —— UI ——
  busy: boolean;
  /** 对话抽取进行中（模型路径可能较慢，用于显示「正在理解…」加载态）。 */
  sending: boolean;
  error: string | null;
  notice: string | null;
  /** 是否发生乐观锁版本冲突（保存 4001）。 */
  versionConflict: boolean;
  clearVersionConflict: () => void;
  clearError: () => void;
  clearNotice: () => void;
  // —— 动作 ——
  bootstrap: () => Promise<void>;
  refreshCondition: () => Promise<void>;
  sendMessage: (text: string) => Promise<boolean>;
  saveField: (field: string, value: unknown) => Promise<boolean>;
  confirmCondition: () => Promise<void>;
  generate: () => Promise<void>;
  recompute: (overrides: apiEndpoints.RecomputeOverrides) => Promise<boolean>;
  persistTrip: (expectedVersionNo?: number) => Promise<SaveResult | null>;
  loadLatest: () => Promise<void>;
  loadVersions: () => Promise<void>;
  loadTripById: (versionId: string) => Promise<TripDetail>;
  pushAssistant: (text: string, tone?: ChatMessage['tone']) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

/** 生成消息 ID。 */
function newId(): string {
  return `m-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

/** 兼容 payload 兼容：抽取本轮 assistant 消息。 */
function repliesToMessages(messages: string[], tone?: ChatMessage['tone']): ChatMessage[] {
  return messages.map((text) => ({
    id: newId(),
    role: 'assistant' as const,
    text,
    at: new Date().toISOString(),
    tone: tone ?? 'normal',
  }));
}

/** 全局状态 Provider。 */
export function AppProvider({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<BackendStatus>('unknown');
  const [mapProvider, setMapProvider] = useState<string>('local');
  const [modelAvailable, setModelAvailable] = useState<boolean>(false);

  const [token, setTokenState] = useState<string | null>(() => getToken());
  const [user, setUser] = useState<User | null>(null);
  const [authOpen, setAuthOpen] = useState<boolean>(false);

  const [attractions, setAttractions] = useState<Attraction[]>([]);
  const [condition, setCondition] = useState<ConditionView | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [lastChanges, setLastChanges] = useState<string[] | null>(null);
  const [savedTrip, setSavedTrip] = useState<TripDetail | null>(null);
  const [latestTrip, setLatestTrip] = useState<TripDetail | null>(null);
  const [versions, setVersions] = useState<TripVersion[]>([]);

  const [busy, setBusy] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [versionConflict, setVersionConflict] = useState<boolean>(false);

  /** 景点 ID → 名称（含缓存）。 */
  const attractionMapRef = useRef<Map<string, Attraction>>(new Map());
  const sessionEpoch = useRef(0);
  const pendingRequests = useRef(0);

  const isCurrentSession = useCallback((epoch: number) => epoch === sessionEpoch.current, []);

  /** 换号或退出时同时作废在途请求，防止旧账号的异步结果写回。 */
  const resetSession = useCallback((nextToken: string | null = null) => {
    sessionEpoch.current += 1;
    pendingRequests.current = 0;
    setToken(nextToken);
    setTokenState(nextToken);
    setUser(null);
    setCondition(null);
    setMessages([]);
    setItinerary(null);
    setLastChanges(null);
    setSavedTrip(null);
    setLatestTrip(null);
    setVersions([]);
    setBusy(false);
    setSending(false);
    setVersionConflict(false);
    setError(null);
    setNotice(null);
    return sessionEpoch.current;
  }, []);

  const beginRequest = useCallback(() => {
    pendingRequests.current += 1;
    setBusy(true);
    return sessionEpoch.current;
  }, []);

  const finishRequest = useCallback((epoch: number) => {
    if (!isCurrentSession(epoch)) return;
    pendingRequests.current = Math.max(0, pendingRequests.current - 1);
    setBusy(pendingRequests.current > 0);
  }, [isCurrentSession]);

  const invalidatePlan = useCallback(() => {
    setItinerary(null);
    setLastChanges(null);
    setVersionConflict(false);
  }, []);

  const attractionName = useCallback((id: string): string => {
    return attractionMapRef.current.get(id)?.name ?? id;
  }, []);

  /** 鉴权失败 → 清会话。 */
  const handleAuthFailure = useCallback(() => {
    resetSession();
    setAuthOpen(true);
  }, [resetSession]);

  /** 统一错误处理：返回中文可读信息。 */
  const handleError = useCallback(
    (err: unknown): string => {
      let text: string;
      if (err instanceof ApiError) {
        text = err.message;
        if (isAuthError(err)) handleAuthFailure();
      } else if (err instanceof Error) {
        text = err.message;
      } else {
        text = '发生未知错误';
      }
      setError(text);
      return text;
    },
    [handleAuthFailure]
  );

  /** 包装：忙态 + 错误捕获。 */
  const run = useCallback(
    async <T,>(fn: () => Promise<T>, opts?: { silent?: boolean }): Promise<T | null> => {
      const epoch = beginRequest();
      if (!opts?.silent) setError(null);
      try {
        const result = await fn();
        return isCurrentSession(epoch) ? result : null;
      } catch (err) {
        if (isCurrentSession(epoch)) handleError(err);
        return null;
      } finally {
        finishRequest(epoch);
      }
    },
    [beginRequest, finishRequest, handleError, isCurrentSession]
  );

  /** 推送助手消息。 */
  const pushAssistant = useCallback((text: string, tone?: ChatMessage['tone']) => {
    setMessages((prev) => [...prev, { id: newId(), role: 'assistant', text, at: new Date().toISOString(), tone }]);
  }, []);

  /** 拉取健康状态 + 地图 Provider。 */
  const refreshHealth = useCallback(async () => {
    try {
      const health = await apiEndpoints.checkHealth();
      setBackend('up');
      setMapProvider(health.mapProvider);
      setModelAvailable(Boolean(health.modelAvailable));
    } catch {
      setBackend('down');
    }
  }, []);

  /** 加载景点字典。 */
  const loadAttractions = useCallback(async () => {
    try {
      const res = await apiEndpoints.listAttractions();
      const map = new Map<string, Attraction>();
      for (const a of res.items) map.set(a.attractionId, a);
      attractionMapRef.current = map;
      setAttractions(res.items);
    } catch {
      /* 景点字典失败不阻塞主流程 */
    }
  }, []);

  /** 刷新条件视图。 */
  const refreshCondition = useCallback(async () => {
    const view = await run(() => apiEndpoints.getCondition());
    if (view) setCondition(view);
  }, [run]);

  /** 初始化：健康检查 + 字典 + （登录后）条件/最新行程。 */
  const bootstrap = useCallback(async () => {
    const epoch = sessionEpoch.current;
    await refreshHealth();
    await loadAttractions();
    if (!isCurrentSession(epoch) || !getToken()) return;
    try {
      const me = await apiEndpoints.getMe();
      if (!isCurrentSession(epoch)) return;
      setUser(me);
    } catch (err) {
      if (isCurrentSession(epoch) && isAuthError(err)) handleAuthFailure();
      return;
    }
    await refreshCondition();
    if (!isCurrentSession(epoch)) return;
    try {
      const latest = await apiEndpoints.getLatestTrip();
      if (!isCurrentSession(epoch)) return;
      setLatestTrip(latest);
    } catch (err) {
      if (isCurrentSession(epoch) && isAuthError(err)) handleAuthFailure();
    }
    if (!isCurrentSession(epoch)) return;
    try {
      const list = await apiEndpoints.listTrips();
      if (!isCurrentSession(epoch)) return;
      setVersions(list.items);
    } catch (err) {
      if (isCurrentSession(epoch) && isAuthError(err)) handleAuthFailure();
    }
  }, [refreshHealth, loadAttractions, refreshCondition, handleAuthFailure, isCurrentSession]);

  // 首次挂载自动引导
  useEffect(() => {
    void bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 登录。 */
  const doLogin = useCallback(
    async (account: string, password: string) => {
      const epoch = resetSession();
      const res = await run(() => apiEndpoints.login(account, password));
      if (!res) return;
      setToken(res.token);
      setTokenState(res.token);
      const me = await run(() => apiEndpoints.getMe());
      if (!me || !isCurrentSession(epoch)) return;
      setUser(me);
      setAuthOpen(false);
      setNotice('登录成功');
      await refreshCondition();
      if (!isCurrentSession(epoch)) return;
      try {
        const latest = await apiEndpoints.getLatestTrip();
        if (!isCurrentSession(epoch)) return;
        setLatestTrip(latest);
      } catch (err) {
        if (isCurrentSession(epoch) && isAuthError(err)) handleAuthFailure();
      }
      if (!isCurrentSession(epoch)) return;
      try {
        const list = await apiEndpoints.listTrips();
        if (!isCurrentSession(epoch)) return;
        setVersions(list.items);
      } catch (err) {
        if (isCurrentSession(epoch) && isAuthError(err)) handleAuthFailure();
      }
    },
    [run, refreshCondition, resetSession, isCurrentSession, handleAuthFailure]
  );

  /** 注册。 */
  const doRegister = useCallback(
    async (account: string, password: string, nickname: string) => {
      const epoch = resetSession();
      const res = await run(() => apiEndpoints.register(account, password, nickname));
      if (!res) return;
      setToken(res.token);
      setTokenState(res.token);
      const me = await run(() => apiEndpoints.getMe());
      if (!me || !isCurrentSession(epoch)) return;
      setUser(me);
      setAuthOpen(false);
      setNotice('注册成功，已自动登录');
      await refreshCondition();
    },
    [run, refreshCondition, resetSession, isCurrentSession]
  );

  /** 登出：清空全部业务状态。 */
  const logout = useCallback(() => {
    resetSession();
    setAuthOpen(false);
  }, [resetSession]);

  // 同源其他标签页换号时也清空旧账号状态，再读取新会话。
  useEffect(() => {
    const syncSession = () => {
      const nextToken = getToken();
      if (nextToken === token) return;
      resetSession(nextToken);
      if (nextToken) void bootstrap();
    };
    window.addEventListener('storage', syncSession);
    return () => window.removeEventListener('storage', syncSession);
  }, [token, resetSession, bootstrap]);

  /** 发送一条对话消息。 */
  const sendMessage = useCallback(
    async (text: string) => {
      const epoch = sessionEpoch.current;
      const trimmed = text.trim();
      if (!trimmed || !getToken()) return false;
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: 'user', text: trimmed, at: new Date().toISOString() },
      ]);
      setSending(true);
      try {
        const reply = await run(() => apiEndpoints.sendDialogMessage(trimmed));
        if (!reply) return false;
        invalidatePlan();
        setCondition({ preference: reply.preference, missing: reply.missing, conflicts: reply.conflicts });
        const tone: ChatMessage['tone'] = reply.conflicts.length > 0 ? 'conflict' : 'normal';
        setMessages((prev) => [...prev, ...repliesToMessages(reply.messages, tone)]);
        return true;
      } finally {
        if (isCurrentSession(epoch)) setSending(false);
      }
    },
    [run, invalidatePlan, isCurrentSession]
  );

  /** 字段级编辑（条件卡片）。 */
  const saveField = useCallback(
    async (field: string, value: unknown) => {
      const view = await run(() => apiEndpoints.editDialogField(field, value));
      if (!view) return false;
      invalidatePlan();
      setCondition({ preference: view.preference, missing: view.missing, conflicts: view.conflicts });
      setMessages((prev) => [...prev, ...repliesToMessages(view.messages)]);
      return true;
    },
    [run, invalidatePlan]
  );

  /** 确认条件。 */
  const confirmCondition = useCallback(async () => {
    const view = await run(() => apiEndpoints.confirmCondition());
    if (!view) return;
    setCondition(view);
    pushAssistant('✅ 条件已确认，可生成行程。', 'success');
    setNotice('条件已确认');
  }, [run, pushAssistant]);

  /** 生成行程。 */
  const generate = useCallback(async () => {
    if (!getToken() || condition?.preference.status !== 'CONFIRMED') {
      setError('请先确认出行条件，再生成行程');
      return;
    }
    const epoch = beginRequest();
    setError(null);
    try {
      const result = await apiEndpoints.generateItinerary();
      if (!isCurrentSession(epoch)) return;
      setItinerary(result);
      setLastChanges(null);
      if (result.status === 'OK') {
        setNotice('行程已生成');
      } else if (result.status === 'TIMEOUT_WITH_CANDIDATE') {
        setNotice('已返回当前候选（求解未在时限内找到更优解）');
      } else {
        setNotice('暂无可行行程，请参考下方「调整建议」修改条件');
      }
    } catch (err) {
      if (!isCurrentSession(epoch)) return;
      // 规划类业务码（3001/3002/3003）在非 0 时仍携带行程载荷：必须渲染，
      // 而不是退化为一句错误提示（无解原因 / warnings / 调整建议都在这份载荷里）。
      if (isPlanPayloadError(err)) {
        const payload = err.data as Itinerary;
        setItinerary(payload);
        setLastChanges(null);
        const noFeasible = err.code === ErrorCode.NO_FEASIBLE_PLAN;
        setNotice(
          noFeasible
            ? '暂无可行行程，请参考下方「调整建议」修改条件'
            : err.code === ErrorCode.SOLVE_TIMEOUT_WITH_CANDIDATE
              ? '已返回当前候选（求解未在时限内找到更优解）'
              : '求解超时且暂无通过校验的方案，请调整条件后重试'
        );
      } else {
        handleError(err);
      }
    } finally {
      finishRequest(epoch);
    }
  }, [condition, beginRequest, finishRequest, isCurrentSession, handleError]);

  /** 重算（删换景点后）。 */
  const recompute = useCallback(
    async (overrides: apiEndpoints.RecomputeOverrides) => {
      if (!getToken() || condition?.preference.status !== 'CONFIRMED') {
        setError('请先确认出行条件，再调整行程');
        return false;
      }
      const epoch = beginRequest();
      setError(null);
      try {
        const result = await apiEndpoints.recomputeItinerary(overrides);
        if (!isCurrentSession(epoch)) return false;
        setItinerary(result.after);
        setLastChanges(result.changes);
        setNotice(`已重算：${result.changes.join('；') || '无变化'}`);
        await refreshCondition();
        return isCurrentSession(epoch);
      } catch (err) {
        if (!isCurrentSession(epoch)) return false;
        // 重算后可能变为无解（3001）——载荷仍是 RecomputeResult（before/after/changes）。
        if (isPlanPayloadError(err)) {
          const payload = err.data as RecomputeResult;
          setItinerary(payload.after);
          setLastChanges(payload.changes);
          setNotice(err.code === ErrorCode.SOLVE_TIMEOUT_WITH_CANDIDATE
            ? '重算已返回通过校验的候选（未找到更优解）'
            : `重算后暂无可行行程：${payload.changes.join('；') || '请参考调整建议'}`);
          await refreshCondition();
          return isCurrentSession(epoch);
        } else {
          handleError(err);
          return false;
        }
      } finally {
        finishRequest(epoch);
      }
    },
    [condition, beginRequest, finishRequest, isCurrentSession, handleError, refreshCondition]
  );

  /** 保存为新版本（乐观锁冲突不静默覆盖，交由 UI 选择）。 */
  const persistTrip = useCallback(
    async (expectedVersionNo?: number): Promise<SaveResult | null> => {
      if (!getToken() || condition?.preference.status !== 'CONFIRMED' || !itinerary?.validation.passed || itinerary.activities.length === 0) {
        setError('请先确认条件并生成通过校验的行程，再保存版本');
        return null;
      }
      const blockedReason = tripSaveBlockReason(itinerary);
      if (blockedReason) {
        setError(blockedReason);
        return null;
      }
      const epoch = beginRequest();
      setError(null);
      try {
        const payload: apiEndpoints.SaveTripPayload = {
          activities: itinerary?.activities,
          destinationLegMode: itinerary.legs?.[itinerary.legs.length - 1]?.mode,
          expectedVersionNo,
        };
        const result = await apiEndpoints.saveTrip(payload);
        if (!isCurrentSession(epoch)) return null;
        setVersionConflict(false);
        const savedMessage = result.created ? `已保存为 V${result.versionNo}` : `内容无变化，仍为 V${result.versionNo}`;
        setNotice([savedMessage, ...(result.warnings ?? [])].join('；'));
        // 保存后刷新「已保存安排」「最新查询结果」与版本列表
        try {
          const detail = await apiEndpoints.getTripById(result.versionId);
          if (!isCurrentSession(epoch)) return null;
          setSavedTrip(detail);
          // 刚保存的版本即服务端最新版本，作为下一次保存的乐观锁基准
          setLatestTrip(detail);
        } catch (err) {
          if (isCurrentSession(epoch) && isAuthError(err)) handleAuthFailure();
        }
        if (!isCurrentSession(epoch)) return null;
        try {
          const list = await apiEndpoints.listTrips();
          if (!isCurrentSession(epoch)) return null;
          setVersions(list.items);
        } catch (err) {
          if (isCurrentSession(epoch) && isAuthError(err)) handleAuthFailure();
        }
        return isCurrentSession(epoch) ? result : null;
      } catch (err) {
        if (!isCurrentSession(epoch)) return null;
        if (err instanceof ApiError && err.code === ErrorCode.VERSION_CONFLICT) {
          // 版本冲突：不弹通用错误，改为让用户选择（刷新 / 强制新版本）
          setVersionConflict(true);
        } else {
          handleError(err);
        }
        return null;
      } finally {
        finishRequest(epoch);
      }
    },
    [condition, itinerary, beginRequest, finishRequest, isCurrentSession, handleAuthFailure, handleError]
  );

  /** 读取最新行程（GET /trips/latest）。 */
  const loadLatest = useCallback(async () => {
    const detail = await run(() => apiEndpoints.getLatestTrip());
    if (detail) {
      setLatestTrip(detail);
      setNotice(`已加载最新查询结果 V${detail.version.versionNo}`);
    }
  }, [run]);

  /** 读取版本列表。 */
  const loadVersions = useCallback(async () => {
    const list = await run(() => apiEndpoints.listTrips());
    if (list) setVersions(list.items);
  }, [run]);

  /** 按版本 ID 读取详情。 */
  const loadTripById = useCallback(
    async (versionId: string): Promise<TripDetail> => {
      const epoch = sessionEpoch.current;
      try {
        const detail = await apiEndpoints.getTripById(versionId);
        if (!isCurrentSession(epoch)) throw new Error('会话已变化，请重新选择行程');
        return detail;
      } catch (err) {
        if (isCurrentSession(epoch)) handleError(err);
        throw err;
      }
    },
    [isCurrentSession, handleError]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      backend,
      mapProvider,
      modelAvailable,
      token,
      user,
      authOpen,
      openAuth: () => setAuthOpen(true),
      closeAuth: () => setAuthOpen(false),
      doLogin,
      doRegister,
      logout,
      attractions,
      attractionName,
      condition,
      messages,
      itinerary,
      lastChanges,
      savedTrip,
      latestTrip,
      versions,
      busy,
      sending,
      error,
      notice,
      versionConflict,
      clearVersionConflict: () => setVersionConflict(false),
      clearError: () => setError(null),
      clearNotice: () => setNotice(null),
      bootstrap,
      refreshCondition,
      sendMessage,
      saveField,
      confirmCondition,
      generate,
      recompute,
      persistTrip,
      loadLatest,
      loadVersions,
      loadTripById,
      pushAssistant,
    }),
    [
      backend,
      mapProvider,
      modelAvailable,
      token,
      user,
      authOpen,
      doLogin,
      doRegister,
      logout,
      attractions,
      attractionName,
      condition,
      messages,
      itinerary,
      lastChanges,
      savedTrip,
      latestTrip,
      versions,
      busy,
      sending,
      error,
      notice,
      versionConflict,
      bootstrap,
      refreshCondition,
      sendMessage,
      saveField,
      confirmCondition,
      generate,
      recompute,
      persistTrip,
      loadLatest,
      loadVersions,
      loadTripById,
      pushAssistant,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** 读取全局状态。 */
export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext 必须在 <AppProvider> 内部使用');
  }
  return ctx;
}

export { ErrorCode };
