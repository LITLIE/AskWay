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
import { isWaypointMode, WaypointSuggestionController, type WaypointSuggestionState } from '../features/plan/waypoint-suggestion-state';
import type {
  Attraction,
  AlongRouteRefreshIntent,
  ChatMessage,
  ConditionView,
  Itinerary,
  Preference,
  RecomputeResult,
  SaveResult,
  SaveReview,
  TripDetail,
  TripVersion,
  User,
  RouteSelection,
  RouteStop,
  WaypointMode,
} from '../api/types';

/** 连接状态。 */
type BackendStatus = 'unknown' | 'up' | 'down';

/** Route-refresh errors may include an opaque query authorization; expose only their safe category. */
function routeReferenceError(error:unknown):Error {
  const message=isAuthError(error)?'登录或行程访问权限已变化，请重新选择行程。':'在线路线参考读取失败，请重试同一次刷新。';
  return error instanceof ApiError?new ApiError(error.code,message):new Error(message);
}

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
  conditionError: string | null;
  versionsError: string | null;
  messages: ChatMessage[];
  messagesHaveEarlier: boolean;
  loadingEarlierMessages: boolean;
  loadEarlierMessages: () => Promise<boolean>;
  // —— 规划 ——
  itinerary: Itinerary | null;
  /** Memory-only query attempt scope; automatic adoption preserves it across receipt changes. */
  routeRepairSessionKey: string | null;
  /** Derived from undo provenance and the existing one-attempt fence; no new workflow state. */
  routeRepairRequiresReview: boolean;
  lastChanges: string[] | null;
  previousPlan: Itinerary | null;
  canUndo: boolean;
  adjustmentPreview: RecomputeResult | null;
  waypointSuggestions: WaypointSuggestionState;
  waypointSuggestionPreview: boolean;
  adoptingAdjustment: boolean;
  saveReview: SaveReview | null;
  workflowError: string | null;
  adoptionUncertain: boolean;
  undoUncertain: boolean;
  saveUncertain: boolean;
  planNeedsRegeneration: boolean;
  // —— 行程版本 ——
  savedTrip: TripDetail | null;
  savedReceipt: SaveResult | null;
  planDirty: boolean;
  latestTrip: TripDetail | null;
  versions: TripVersion[];
  versionsLoading: boolean;
  latestLoading: boolean;
  // —— UI ——
  busy: boolean;
  /** 对话抽取进行中（模型路径可能较慢，用于显示「正在理解…」加载态）。 */
  sending: boolean;
  error: string | null;
  notice: string | null;
  noticeSeverity: 'success' | 'info' | 'warning';
  /** 是否发生乐观锁版本冲突（保存 4001）。 */
  versionConflict: boolean;
  clearVersionConflict: () => void;
  clearError: () => void;
  clearNotice: () => void;
  // —— 动作 ——
  bootstrap: () => Promise<void>;
  refreshCondition: () => Promise<boolean>;
  sendMessage: (text: string) => Promise<boolean>;
  cancelDialog: () => void;
  saveField: (field: string, value: unknown) => Promise<boolean>;
  startNewJourney:()=>Promise<boolean>;
  applyEditorial: (id:string, expected:{prefId:string;updatedAt:string}, stops:{attractionId:string;stayMinutes:number}[],clientRequestId:string)=>Promise<boolean>;
  saveRouteStops: (stops: RouteStop[], mode: WaypointMode) => Promise<boolean>;
  queryWaypointSuggestions: () => Promise<boolean>;
  previewWaypointSuggestion: (suggestionId: string) => Promise<boolean>;
  ignoreWaypointSuggestions: () => boolean;
  removeWaypointSuggestion: (suggestionId: string) => boolean;
  confirmCondition: () => Promise<void>;
  generate: () => Promise<void>;
  recompute: (overrides: apiEndpoints.RecomputeOverrides) => Promise<boolean>;
  adoptAdjustment: () => Promise<boolean>;
  applyRouteRepairs: (selections: RouteSelection[]) => Promise<boolean>;
  discardAdjustment: () => void;
  reconcileAdjustment: () => Promise<void>;
  retryAdjustment: () => Promise<boolean>;
  undoRecompute: () => Promise<boolean>;
  persistTrip: (expectedVersionNo?: number) => Promise<SaveResult | null>;
  acceptSaveReview: () => Promise<SaveResult | null>;
  retrySaveReview: () => Promise<SaveResult | null>;
  discardSaveReview: () => void;
  loadLatest: () => Promise<void>;
  loadVersions: () => Promise<void>;
  loadTripById: (versionId: string, options?:{alongRouteRefreshIntent?:string;isCurrent?:()=>boolean}) => Promise<TripDetail>;
  prepareTripRouteRefresh:(versionId:string,options?:{isCurrent?:()=>boolean})=>Promise<AlongRouteRefreshIntent>;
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

/** Compare planning meaning, not storage timestamps or confirmation display metadata. */
function planningConditionKey(pref: Preference): string {
  const keys = ['prefId', 'userId', 'status', 'tripDate', 'departTime', 'durationLimit', 'origin', 'destination', 'budgetScope', 'budgetAmount', 'partySize', 'walkLimit', 'petNeed'] as const;
  const unresolved = (pref as Preference & { unresolvedPlaces?: { mustVisit?: string[]; avoidVisit?: string[] } }).unresolvedPlaces;
  const sorted = (items: string[] = []) => [...new Set(items)].sort();
  return JSON.stringify([
    ...keys.map(key => pref[key] ?? null), sorted(pref.mustVisit), sorted(pref.avoidVisit),
    sorted(pref.allowedModes ?? ['WALK', 'BIKE', 'BUS']), sorted(unresolved?.mustVisit), sorted(unresolved?.avoidVisit),
    pref.waypointMode ?? 'MANUAL',
    pref.routeStops?.map(stop => [stop.stopId, stop.role, stop.name, stop.coord?.lat, stop.coord?.lng,
      stop.system, stop.source, stop.verified, stop.attractionId ?? null, stop.stayMinutes ?? 0, stop.note ?? '']) ?? null,
  ]);
}

/** Transport/parse/internal failures cannot prove that a mutation never committed. */
function outcomeUncertain(err: unknown): boolean {
  return !(err instanceof ApiError) || err.code === ErrorCode.INTERNAL_ERROR;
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
  const [conditionError, setConditionError] = useState<string | null>(null);
  const [versionsError, setVersionsError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesHaveEarlier, setMessagesHaveEarlier] = useState(false);
  const [loadingEarlierMessages, setLoadingEarlierMessages] = useState(false);
  const [itinerary, setItinerary] = useState<Itinerary | null>(null);
  const [routeRepairSessionKey,setRouteRepairSessionKey] = useState<string | null>(null);
  const [lastChanges, setLastChanges] = useState<string[] | null>(null);
  const [previousPlan, setPreviousPlan] = useState<Itinerary | null>(null);
  const [undoToken, setUndoToken] = useState<string | null>(null);
  const [adjustmentPreview, setAdjustmentPreview] = useState<RecomputeResult | null>(null);
  const [waypointSuggestions, setWaypointSuggestions] = useState<WaypointSuggestionState>({ status: 'IDLE', result: null, error: null });
  const [adoptingAdjustment, setAdoptingAdjustment] = useState(false);
  const [saveReview, setSaveReview] = useState<SaveReview | null>(null);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [adoptionUncertain, setAdoptionUncertain] = useState(false);
  const [undoUncertain, setUndoUncertain] = useState(false);
  const [saveUncertain, setSaveUncertain] = useState(false);
  const [planNeedsRegeneration, setPlanNeedsRegeneration] = useState(false);
  const [savedTrip, setSavedTrip] = useState<TripDetail | null>(null);
  const [savedReceipt, setSavedReceipt] = useState<SaveResult | null>(null);
  const [planDirty, setPlanDirty] = useState(false);
  const [latestTrip, setLatestTrip] = useState<TripDetail | null>(null);
  const [versions, setVersions] = useState<TripVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [latestLoading, setLatestLoading] = useState(false);

  const [busy, setBusy] = useState<boolean>(false);
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeSeverity, setNoticeSeverity] = useState<'success' | 'info' | 'warning'>('info');
  const [versionConflict, setVersionConflict] = useState<boolean>(false);

  /** 景点 ID → 名称（含缓存）。 */
  const attractionMapRef = useRef<Map<string, Attraction>>(new Map());
  const sessionEpoch = useRef(0);
  const draftRead = useRef(0);
  const currentJourneyId = useRef<string | null>(null);
  const draftMessagesBefore = useRef<number | undefined>(undefined);
  const pendingRequests = useRef(0);
  const dialogRequest = useRef<{ epoch: number; controller: AbortController } | null>(null);
  const conditionRevision = useRef(0);
  const conditionRead = useRef(0);
  const currentCondition = useRef<ConditionView | null>(null);
  const planConditionKey = useRef<string | null>(null);
  const adjustmentRequest = useRef<apiEndpoints.RecomputeOverrides | null>(null);
  const adjustmentGeneration = useRef(0);
  const adjustmentController = useRef<AbortController | null>(null);
  const adoptionInFlight = useRef<number | null>(null);
  const adoptionOutcomeUnknown = useRef(false);
  const suggestionControllerRef = useRef<WaypointSuggestionController | null>(null);
  if (!suggestionControllerRef.current) suggestionControllerRef.current = new WaypointSuggestionController(setWaypointSuggestions);
  const suggestionController = suggestionControllerRef.current;
  const attemptedRepairBatches = useRef<Set<string>>(new Set());
  const autoRepairProposal = useRef<string | null>(null);
  const autoRepairUndo = useRef<string | null>(null);
  const saveExpectedVersion = useRef<number | undefined>(undefined);
  const versionsRead = useRef(0);
  const latestRead = useRef(0);

  const routeRepairRequiresReview = Boolean((undoToken && autoRepairUndo.current !== undoToken) ||
    (!undoToken && routeRepairSessionKey && attemptedRepairBatches.current.has(routeRepairSessionKey) && !autoRepairProposal.current && !busy));
  const waypointSuggestionPreview = Boolean(adjustmentRequest.current?.waypointSuggestion);

  const isCurrentSession = useCallback((epoch: number) => epoch === sessionEpoch.current, []);

  /** 换号或退出时同时作废在途请求，防止旧账号的异步结果写回。 */
  const resetSession = useCallback((nextToken: string | null = null) => {
    sessionEpoch.current += 1;
    draftRead.current += 1;
    currentJourneyId.current = null;
    draftMessagesBefore.current = undefined;
    conditionRevision.current += 1;
    currentCondition.current = null;
    planConditionKey.current = null;
    adjustmentRequest.current = null;
    adjustmentGeneration.current++;
    adjustmentController.current?.abort(); adjustmentController.current = null;
    adoptionInFlight.current = null; setAdoptingAdjustment(false);
    adoptionOutcomeUnknown.current = false;
    suggestionController.invalidate();
    saveExpectedVersion.current = undefined;
    versionsRead.current += 1;
    latestRead.current += 1;
    setAdjustmentPreview(null);
    setSaveReview(null);
    setWorkflowError(null);
    setAdoptionUncertain(false); setUndoUncertain(false); setSaveUncertain(false);
    setPlanNeedsRegeneration(false);
    setVersionsLoading(false);
    setLatestLoading(false);
    dialogRequest.current?.controller.abort();
    dialogRequest.current = null;
    pendingRequests.current = 0;
    setToken(nextToken);
    setTokenState(nextToken);
    setUser(null);
    setCondition(null);
    setConditionError(null);
    setVersionsError(null);
    setMessages([]);
    setMessagesHaveEarlier(false);
    setLoadingEarlierMessages(false);
    setItinerary(null);
    setRouteRepairSessionKey(null);attemptedRepairBatches.current.clear();autoRepairProposal.current=null;autoRepairUndo.current=null;
    setLastChanges(null);
    setPreviousPlan(null);
    setUndoToken(null);
    setSavedTrip(null);
    setSavedReceipt(null);
    setPlanDirty(false);
    setLatestTrip(null);
    setVersions([]);
    setBusy(false);
    setSending(false);
    setVersionConflict(false);
    setError(null);
    setNotice(null);
    return sessionEpoch.current;
  }, [suggestionController]);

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
    adoptionOutcomeUnknown.current = false;
    planConditionKey.current = null;
    adjustmentRequest.current = null;
    adjustmentGeneration.current++;
    adjustmentController.current?.abort(); adjustmentController.current = null;
    suggestionController.invalidate();
    saveExpectedVersion.current = undefined;
    setAdjustmentPreview(null);
    setSaveReview(null);
    setWorkflowError(null);
    setAdoptionUncertain(false); setUndoUncertain(false); setSaveUncertain(false);
    setPlanNeedsRegeneration(false);
    setItinerary(null);
    setRouteRepairSessionKey(null);attemptedRepairBatches.current.clear();autoRepairProposal.current=null;autoRepairUndo.current=null;
    setLastChanges(null);
    setPreviousPlan(null);
    setUndoToken(null);
    setVersionConflict(false);
    setSavedReceipt(null);
    setPlanDirty(false);
  }, [suggestionController]);

  const acceptCondition = useCallback((view: ConditionView) => {
    const oldPreference = currentCondition.current?.preference;
    if (oldPreference && (planningConditionKey(oldPreference) !== planningConditionKey(view.preference) || oldPreference.updatedAt !== view.preference.updatedAt)) suggestionController.invalidate();
    if (planConditionKey.current && planConditionKey.current !== planningConditionKey(view.preference)) {
      invalidatePlan();
      setNotice('出行条件已变化，旧方案已失效，请确认条件后重新生成。');
      setNoticeSeverity('info');
    }
    conditionRevision.current += 1;
    currentCondition.current = view;
    setCondition(view);
    setConditionError(null);
  }, [invalidatePlan, suggestionController]);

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

  /** A read belongs to one local revision; newer reads or mutations supersede it. */
  const readCondition = useCallback(async (): Promise<ConditionView | null> => {
    const epoch = beginRequest(), revision = conditionRevision.current, request = ++conditionRead.current;
    const current = () => isCurrentSession(epoch) && revision === conditionRevision.current && request === conditionRead.current;
    setError(null);
    try {
      const view = await apiEndpoints.getCondition();
      if (!current()) return null;
      acceptCondition(view);
      return view;
    } catch (err) {
      if (current()) {
        handleError(err);
        if (isCurrentSession(epoch)) setConditionError('出行条件加载失败，请重试。');
      }
      return null;
    } finally { finishRequest(epoch); }
  }, [beginRequest, finishRequest, isCurrentSession, acceptCondition, handleError]);

  const refreshCondition = useCallback(async () => (await readCondition()) !== null, [readCondition]);

  /** Load the current server-owned journey, condition and newest bounded message page together. */
  const loadPlanningDraft = useCallback(async (): Promise<boolean> => {
    const epoch = sessionEpoch.current, revision = conditionRevision.current, request = ++draftRead.current;
    const current = () => isCurrentSession(epoch) && revision === conditionRevision.current && request === draftRead.current;
    const operationEpoch = beginRequest();
    try {
      const draft = await apiEndpoints.getPlanningDraft({ limit: 50 });
      if (!current()) return false;
      currentJourneyId.current = draft.journeyId;
      draftMessagesBefore.current = draft.messagesBefore;
      setMessages(draft.messages.map(message => ({ id: message.id, role: message.role, text: message.text, at: message.createdAt })));
      setMessagesHaveEarlier(draft.messagesHasMore);
      setLoadingEarlierMessages(false);
      acceptCondition(draft.condition);
      return true;
    } catch (err) {
      if (current()) {
        handleError(err);
        if (isCurrentSession(epoch)) setConditionError('当前旅行草稿加载失败，请重试。');
      }
      return false;
    } finally {
      finishRequest(operationEpoch);
    }
  }, [beginRequest, finishRequest, isCurrentSession, acceptCondition, handleError]);

  const loadEarlierMessages = useCallback(async (): Promise<boolean> => {
    const journeyId = currentJourneyId.current, before = draftMessagesBefore.current;
    if (!journeyId || before === undefined || !messagesHaveEarlier || loadingEarlierMessages) return false;
    const epoch = sessionEpoch.current, request = ++draftRead.current;
    const current = () => isCurrentSession(epoch) && request === draftRead.current && currentJourneyId.current === journeyId;
    const operationEpoch = beginRequest();
    setLoadingEarlierMessages(true);
    try {
      const page = await apiEndpoints.getPlanningDraft({ limit: 50, before });
      if (!current() || page.journeyId !== journeyId) return false;
      setMessages(previous => {
        const seen = new Set(page.messages.map(message => message.id));
        return [
          ...page.messages.map(message => ({ id: message.id, role: message.role, text: message.text, at: message.createdAt })),
          ...previous.filter(message => !seen.has(message.id)),
        ];
      });
      draftMessagesBefore.current = page.messagesBefore;
      setMessagesHaveEarlier(page.messagesHasMore);
      return true;
    } catch (err) {
      if (current()) handleError(err);
      return false;
    } finally {
      if (current()) setLoadingEarlierMessages(false);
      finishRequest(operationEpoch);
    }
  }, [messagesHaveEarlier, loadingEarlierMessages, beginRequest, finishRequest, isCurrentSession, handleError]);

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
    if (!await loadPlanningDraft()) return;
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
  }, [refreshHealth, loadAttractions, loadPlanningDraft, handleAuthFailure, isCurrentSession]);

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
      setNoticeSeverity('success');
      if (!await loadPlanningDraft()) return;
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
    [run, loadPlanningDraft, resetSession, isCurrentSession, handleAuthFailure]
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
      setNoticeSeverity('success');
      await loadPlanningDraft();
    },
    [run, loadPlanningDraft, resetSession, isCurrentSession]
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
      const trimmed = text.trim();
      if (!trimmed || !getToken() || dialogRequest.current) return false;
      suggestionController.invalidate();
      conditionRevision.current += 1;
      const epoch = beginRequest();
      const request = { epoch, controller: new AbortController() };
      dialogRequest.current = request;
      const current = () => isCurrentSession(epoch) && dialogRequest.current === request;
      setError(null);
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: 'user', text: trimmed, at: new Date().toISOString() },
      ]);
      setSending(true);
      try {
        const reply = await apiEndpoints.sendDialogMessage(trimmed, { signal: request.controller.signal });
        if (!current()) return false;
        invalidatePlan();
        acceptCondition({ preference: reply.preference, missing: reply.missing, conflicts: reply.conflicts });
        const tone: ChatMessage['tone'] = reply.conflicts.length > 0 ? 'conflict' : 'normal';
        setMessages((prev) => [...prev, ...repliesToMessages(reply.messages, tone)]);
        return true;
      } catch (err) {
        if (current()) handleError(err);
        return false;
      } finally {
        if (current()) {
          dialogRequest.current = null;
          setSending(false);
          finishRequest(epoch);
        }
      }
    },
    [beginRequest, finishRequest, handleError, invalidatePlan, isCurrentSession, acceptCondition, suggestionController]
  );

  const cancelDialog = useCallback(() => {
    const request = dialogRequest.current;
    if (!request) return;
    dialogRequest.current = null;
    request.controller.abort();
    setSending(false);
    finishRequest(request.epoch);
    setNotice('已停止等待，输入已保留。服务端可能仍在处理，请刷新条件后再继续。');
    setNoticeSeverity('info');
  }, [finishRequest]);

  /** 字段级编辑（条件卡片）。 */
  const saveField = useCallback(
    async (field: string, value: unknown) => {
      suggestionController.invalidate();
      conditionRevision.current += 1;
      const view = await run(() => apiEndpoints.editDialogField(field, value));
      if (!view) return false;
      invalidatePlan();
      acceptCondition({ preference: view.preference, missing: view.missing, conflicts: view.conflicts });
      setMessages((prev) => [...prev, ...repliesToMessages(view.messages)]);
      return true;
    },
    [run, invalidatePlan, acceptCondition, suggestionController]
  );

  /** The editor applies route choices and mode in one authoritative condition transaction. */
  const saveRouteStops = useCallback(async (stops: RouteStop[], mode: WaypointMode) => {
    const currentMode = currentCondition.current?.preference.waypointMode;
    if (!getToken() || !isWaypointMode(mode) || (currentMode !== undefined && !isWaypointMode(currentMode))) { setError('未知途经模式，请重新确认条件。'); return false; }
    // An unchanged mode keeps G2's existing single-field transaction; a mode change is one PATCH with both facts.
    if (mode === (currentMode ?? 'MANUAL')) return saveField('routeStops', stops);
    suggestionController.invalidate();
    const epoch = sessionEpoch.current, revision = ++conditionRevision.current;
    const view = await run(() => apiEndpoints.patchCondition({ routeStops: stops, waypointMode: mode }));
    if (!view || !isCurrentSession(epoch) || revision !== conditionRevision.current) return false;
    invalidatePlan(); acceptCondition(view);
    pushAssistant('已应用路线点与途经模式，请核对并确认条件。'); return true;
  }, [run, isCurrentSession, invalidatePlan, acceptCondition, pushAssistant, suggestionController, saveField]);

  const editorialInFlight=useRef<{epoch:number}|null>(null);
  const applyEditorial=useCallback(async(id:string,expected:{prefId:string;updatedAt:string},stops:{attractionId:string;stayMinutes:number}[],clientRequestId:string)=>{
    if(editorialInFlight.current?.epoch===sessionEpoch.current||busy||sending||adoptionUncertain||undoUncertain||saveUncertain||adjustmentPreview||saveReview){setError('请先完成或取消当前操作，再应用路线灵感。');return false;}
    const pref=currentCondition.current?.preference;
    if(!getToken()||!pref||pref.prefId!==expected.prefId||pref.updatedAt!==expected.updatedAt){setError('当前草稿已变化，请重新核对后预览。');return false;}
    const request={epoch:sessionEpoch.current};editorialInFlight.current=request;
    const epoch=request.epoch,revision=++conditionRevision.current;
    try{const view=await run(()=>apiEndpoints.applyEditorialRoute(id,{expectedPrefId:expected.prefId,expectedUpdatedAt:expected.updatedAt,stops,clientRequestId}));
      if(!view||!isCurrentSession(epoch)||revision!==conditionRevision.current)return false;
      suggestionController.invalidate();invalidatePlan();acceptCondition(view);pushAssistant('已应用路线灵感，日期、预算等条件已保留。请核对条件后生成路线。');return true;
    }finally{if(editorialInFlight.current===request)editorialInFlight.current=null;}
  },[busy,sending,adoptionUncertain,undoUncertain,saveUncertain,adjustmentPreview,saveReview,run,isCurrentSession,suggestionController,invalidatePlan,acceptCondition,pushAssistant]);

  const newJourneyInFlight=useRef<{epoch:number}|null>(null);
  const startNewJourney=useCallback(async()=>{
    const pref=currentCondition.current?.preference;if(!getToken()||!pref)return false;
    if(newJourneyInFlight.current?.epoch===sessionEpoch.current||busy||sending||adoptionUncertain||undoUncertain||saveUncertain||adjustmentPreview||saveReview){setError('请先完成或取消当前操作，再开始新的旅行。');return false;}
    const request={epoch:sessionEpoch.current};newJourneyInFlight.current=request;
    try{const response=await run(()=>apiEndpoints.newPlanningDraft(pref.prefId));if(!response||!isCurrentSession(request.epoch))return false;
      draftRead.current += 1;setLoadingEarlierMessages(false);
      invalidatePlan();currentJourneyId.current=response.journeyId;draftMessagesBefore.current=response.messagesBefore;setMessages(response.messages.map(message=>({id:message.id,role:message.role,text:message.text,at:message.createdAt})));setMessagesHaveEarlier(response.messagesHasMore);acceptCondition(response.condition);try{sessionStorage.removeItem('askway.planning.input.'+pref.userId)}catch{}setNotice('已开始新的旅行，之前保存的旅行仍在“行程”中。');setNoticeSeverity('success');return true;
    }finally{if(newJourneyInFlight.current===request)newJourneyInFlight.current=null;}
  },[busy,sending,adoptionUncertain,undoUncertain,saveUncertain,adjustmentPreview,saveReview,run,isCurrentSession,invalidatePlan,acceptCondition]);

  /** 确认条件。 */
  const confirmCondition = useCallback(async () => {
    suggestionController.invalidate();
    conditionRevision.current += 1;
    const view = await run(() => apiEndpoints.confirmCondition());
    if (!view) return;
    acceptCondition(view);
    pushAssistant('✅ 条件已确认，可生成行程。', 'success');
    setNotice('条件已确认');
    setNoticeSeverity('success');
  }, [run, pushAssistant, acceptCondition, suggestionController]);

  /** 生成行程。 */
  const generate = useCallback(async () => {
    if (!getToken()) {
      setError('请先确认出行条件，再生成行程');
      return;
    }
    suggestionController.invalidate();
    adjustmentGeneration.current++;
    adjustmentController.current?.abort(); adjustmentController.current = null;
    // A stale-plan recovery may start while another page has already changed conditions.
    // Read the authoritative view before generating and reject a concurrent change afterward.
    const view = await readCondition();
    if (!view || view.preference.status !== 'CONFIRMED') {
      setError('请先核对并确认最新出行条件，再生成行程');
      return;
    }
    const epoch = beginRequest();
    const revision = conditionRevision.current;
    const stillMatches = async () => {
      const latest = await apiEndpoints.getCondition();
      if (!isCurrentSession(epoch) || revision !== conditionRevision.current) return false;
      if (planningConditionKey(latest.preference) !== planningConditionKey(view.preference)) {
        acceptCondition(latest);
        setError('生成期间出行条件已改变，请核对最新条件后重新生成。');
        return false;
      }
      return true;
    };
    setError(null);
    try {
      const result = await apiEndpoints.generateItinerary();
      if (!isCurrentSession(epoch) || revision !== conditionRevision.current) return;
      if (!await stillMatches()) return;
      planConditionKey.current = planningConditionKey(view.preference);
      adjustmentRequest.current = null;
      setAdjustmentPreview(null);
      setSaveReview(null);
      setWorkflowError(null);
      setAdoptionUncertain(false); setUndoUncertain(false); setSaveUncertain(false);
      adoptionOutcomeUnknown.current = false;
      setPlanNeedsRegeneration(!result.planReceipt && result.validation.passed);
      setItinerary(result);
      setRouteRepairSessionKey(newId());attemptedRepairBatches.current.clear();autoRepairProposal.current=null;autoRepairUndo.current=null;
      setPreviousPlan(null);
      setUndoToken(null);
      setSavedReceipt(null);
      setPlanDirty(true);
      setNoticeSeverity(result.status === 'OK' && !result.estimated && !result.warnings.length && !result.validation.uncertainties?.length ? 'success' : 'warning');
      setLastChanges(null);
      if (result.status === 'OK') {
        setNotice('行程已生成');
      } else if (result.status === 'TIMEOUT_WITH_CANDIDATE') {
        setNotice('已返回当前候选（求解未在时限内找到更优解）');
      } else {
        setNotice('暂无可行行程，请参考下方「调整建议」修改条件');
      }
    } catch (err) {
      if (!isCurrentSession(epoch) || revision !== conditionRevision.current) return;
      // 规划类业务码（3001/3002/3003）在非 0 时仍携带行程载荷：必须渲染，
      // 而不是退化为一句错误提示（无解原因 / warnings / 调整建议都在这份载荷里）。
      if (isPlanPayloadError(err)) {
        try { if (!await stillMatches()) return; }
        catch (refreshError) { if (isCurrentSession(epoch)) handleError(refreshError); return; }
        const payload = err.data as Itinerary;
        planConditionKey.current = planningConditionKey(view.preference);
        adjustmentRequest.current = null;
        setAdjustmentPreview(null);
        setSaveReview(null);
        setWorkflowError(null);
        setAdoptionUncertain(false); setUndoUncertain(false); setSaveUncertain(false);
        adoptionOutcomeUnknown.current = false;
        setPlanNeedsRegeneration(!payload.planReceipt && payload.validation.passed);
        setItinerary(payload);
        setRouteRepairSessionKey(newId());attemptedRepairBatches.current.clear();autoRepairProposal.current=null;autoRepairUndo.current=null;
        setPreviousPlan(null);
        setUndoToken(null);
        setSavedReceipt(null);
        setPlanDirty(true);
        setNoticeSeverity('warning');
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
  }, [readCondition, acceptCondition, beginRequest, finishRequest, isCurrentSession, handleError, suggestionController]);

  const handleWorkflowError = useCallback((err: unknown, saving = false) => {
    setWorkflowError(handleError(err));
    if (err instanceof ApiError && (err.code === ErrorCode.CONDITION_MISSING || (saving && err.code === ErrorCode.CONDITION_CONFLICT) || (err.data as { reason?: string } | undefined)?.reason === 'PLAN_REGENERATION_REQUIRED')) {
      setPlanNeedsRegeneration(true);
    }
  }, [handleError]);

  /** A preview never changes the active route, saved state, or confirmed conditions. */
  const recompute = useCallback(async (overrides: apiEndpoints.RecomputeOverrides) => {
    if (!getToken() || condition?.preference.status !== 'CONFIRMED' || !itinerary?.planReceipt || planNeedsRegeneration || adoptionUncertain || undoUncertain) {
      setError('当前方案需要重新生成，再预览调整。');
      return false;
    }
    const epoch = beginRequest(), revision = conditionRevision.current, generation = ++adjustmentGeneration.current;
    adjustmentController.current?.abort();
    const controller = new AbortController(); adjustmentController.current = controller;
    const cancelled = new Promise<never>((_resolve, reject) => controller.signal.addEventListener('abort', () => reject(new Error('调整预览已取消')), { once: true }));
    const current = () => isCurrentSession(epoch) && revision === conditionRevision.current && generation === adjustmentGeneration.current;
    adjustmentRequest.current = overrides;
    setError(null); setWorkflowError(null); setSaveReview(null);
    try {
      const result = await Promise.race([apiEndpoints.recomputeItinerary({ ...overrides, basePlanReceipt: itinerary.planReceipt }, { signal: controller.signal }), cancelled]);
      if (!current()) return false;
      setAdjustmentPreview(result);
      return true;
    } catch (err) {
      if (!current()) return false;
      if (isPlanPayloadError(err)) {
        const preview = err.data as RecomputeResult;
        if (preview.before && preview.after) setAdjustmentPreview({ ...preview, proposalToken: undefined });
      }
      handleWorkflowError(err);
      return false;
    } finally { if (adjustmentController.current === controller) adjustmentController.current = null; finishRequest(epoch); }
  }, [condition, itinerary, planNeedsRegeneration, adoptionUncertain, undoUncertain, beginRequest, finishRequest, isCurrentSession, handleWorkflowError]);

  const discardAdjustment = useCallback(() => {
    if (adoptionUncertain || adoptionOutcomeUnknown.current || adoptionInFlight.current !== null) return;
    adjustmentGeneration.current++;
    adjustmentController.current?.abort(); adjustmentController.current = null;
    setAdjustmentPreview(null); setWorkflowError(null); adjustmentRequest.current = null;
  }, [adoptionUncertain]);
  const reconcileAdjustment = useCallback(async () => {
    const latest = await readCondition();
    if (!latest) return;
    invalidatePlan();
    setNotice('已读取最新条件，请重新生成路线；已保存版本仍可在「我的行程」查看。');
    setNoticeSeverity('info');
  }, [readCondition, invalidatePlan]);
  const retryAdjustment = useCallback(async () => adjustmentRequest.current ? recompute(adjustmentRequest.current) : false, [recompute]);

  const queryWaypointSuggestions = useCallback(async () => {
    const pref = currentCondition.current?.preference, mode = pref?.waypointMode === undefined ? 'MANUAL' : pref.waypointMode;
    if (!getToken() || !pref || pref.status !== 'CONFIRMED' || !isWaypointMode(mode) || mode === 'MANUAL' || !itinerary?.planReceipt ||
      !itinerary.validation.passed || planNeedsRegeneration || adoptionUncertain || undoUncertain || saveUncertain || adoptionInFlight.current !== null ||
      planConditionKey.current !== planningConditionKey(pref)) return false;
    suggestionController.bind({ ownerEpoch: sessionEpoch.current, conditionKey: JSON.stringify([planningConditionKey(pref), pref.updatedAt ?? null]), basePlanReceipt: itinerary.planReceipt, mode });
    return suggestionController.load(apiEndpoints.queryWaypointSuggestions, err => { if (isAuthError(err)) handleAuthFailure(); });
  }, [itinerary, planNeedsRegeneration, adoptionUncertain, undoUncertain, saveUncertain, suggestionController, handleAuthFailure]);

  const previewWaypointSuggestion = useCallback(async (suggestionId: string) => {
    if (adoptionUncertain || adoptionInFlight.current !== null || pendingRequests.current > 0) return false;
    const selection = suggestionController.selection(suggestionId);
    return selection ? recompute({ waypointSuggestion: selection }) : false;
  }, [recompute, adoptionUncertain, suggestionController]);

  const ignoreWaypointSuggestions = useCallback(() => {
    if (adoptionUncertain || adoptionOutcomeUnknown.current || adoptionInFlight.current !== null) return false;
    suggestionController.dismiss();
    if (adjustmentRequest.current?.waypointSuggestion) discardAdjustment();
    return true;
  }, [adoptionUncertain, suggestionController, discardAdjustment]);

  const removeWaypointSuggestion = useCallback((suggestionId: string) => {
    if (adoptionUncertain || adoptionOutcomeUnknown.current || adoptionInFlight.current !== null) return false;
    const removed = suggestionController.remove(suggestionId);
    if (removed && adjustmentRequest.current?.waypointSuggestion?.suggestionId === suggestionId) discardAdjustment();
    return removed;
  }, [adoptionUncertain, suggestionController, discardAdjustment]);

  useEffect(() => {
    const expiresAt = waypointSuggestions.result?.expiresAt;
    if (!expiresAt) return;
    const timer = setTimeout(() => suggestionController.expire(), Math.max(1, Math.min(Date.parse(expiresAt) - Date.now() + 1, 2147483647)));
    return () => clearTimeout(timer);
  }, [waypointSuggestions.result?.expiresAt, suggestionController]);
  useEffect(() => () => { suggestionController.cancelQuery(); adjustmentController.current?.abort(); }, [suggestionController]);

  /** Both manual comparison and automatic geometry repair use this exact adoption path. */
  const adoptPreview = useCallback(async (preview: RecomputeResult, preserveRepairSession = false) => {
    if (!preview.proposalToken || planNeedsRegeneration || adoptionInFlight.current !== null) return false;
    const isRepair = preserveRepairSession || autoRepairProposal.current === preview.proposalToken;
    const epoch = beginRequest(), revision = ++conditionRevision.current;
    adoptionInFlight.current = epoch; setAdoptingAdjustment(true);
    suggestionController.cancelQuery();
    const current = () => isCurrentSession(epoch) && revision === conditionRevision.current;
    setWorkflowError(null); setError(null);
    try {
      const result = await apiEndpoints.adoptAdjustment(preview.proposalToken, itinerary?.alongRouteContext?.contextId);
      if (!current()) return false;
      suggestionController.invalidate();
      adjustmentGeneration.current++;
      planConditionKey.current = planningConditionKey(result.afterPreference);
      setPreviousPlan(itinerary);
      setItinerary({ ...result.after, planReceipt: result.planReceipt, alongRouteContext: result.alongRouteContext });
      setUndoToken(result.undoToken);
      setLastChanges(preview.changes);
      setSavedReceipt(null); setPlanDirty(true); setAdjustmentPreview(null);
      setAdoptionUncertain(false);
      adoptionOutcomeUnknown.current = false;
      setUndoUncertain(false);
      adjustmentRequest.current = null;
      autoRepairUndo.current = isRepair ? result.undoToken : null;
      autoRepairProposal.current = null;
      if (!isRepair) {setRouteRepairSessionKey(newId());attemptedRepairBatches.current.clear();}
      acceptCondition({ preference: result.afterPreference, missing: [], conflicts: [] });
      setNotice(isRepair ? '已采用补查路线，到达时刻与校验已重新计算；当前方案未保存，可撤销。' : '已采用调整；当前方案未保存。'); setNoticeSeverity('info');
      return true;
    } catch (err) {
      if (current()) { if (outcomeUncertain(err)) { adoptionOutcomeUnknown.current = true; setAdoptionUncertain(true); } handleWorkflowError(err); }
      return false;
    } finally {
      if (isCurrentSession(epoch) && adoptionInFlight.current === epoch) { adoptionInFlight.current = null; setAdoptingAdjustment(false); }
      finishRequest(epoch);
    }
  }, [planNeedsRegeneration, itinerary, beginRequest, finishRequest, isCurrentSession, acceptCondition, handleWorkflowError, suggestionController]);

  const adoptAdjustment = useCallback(async()=>adjustmentPreview ? adoptPreview(adjustmentPreview) : false,[adjustmentPreview,adoptPreview]);

  /** Adopt only server-owned quote identities as a batch, never client duration/fare/geometry values. */
  const applyRouteRepairs = useCallback(async (selections: RouteSelection[]) => {
    const eligible=selections.filter(selection=>{
      const leg=itinerary?.legs?.find(leg=>leg.seq===selection.legSeq);
      return Boolean(leg && (!leg.userSelected || leg.routeId===selection.routeId));
    });
    if (!eligible.length || routeRepairRequiresReview || !routeRepairSessionKey || attemptedRepairBatches.current.has(routeRepairSessionKey) ||
      !getToken() || condition?.preference.status !== 'CONFIRMED' || !itinerary?.planReceipt || planNeedsRegeneration ||
      pendingRequests.current > 0 || busy || adjustmentPreview || adjustmentRequest.current || saveReview ||
      adoptionUncertain || undoUncertain || saveUncertain) return false;
    attemptedRepairBatches.current.add(routeRepairSessionKey);
    const epoch=beginRequest(),revision=conditionRevision.current;
    const current=()=>isCurrentSession(epoch)&&revision===conditionRevision.current;
    setError(null);setWorkflowError(null);
    try {
      const preview=await apiEndpoints.recomputeItinerary({routeSelections:eligible,basePlanReceipt:itinerary.planReceipt});
      if (!current() || pendingRequests.current !== 1 || adjustmentRequest.current) return false;
      if (!preview.proposalToken || !preview.after?.validation.passed) throw new Error('补查路线未通过独立校验，原方案已保留，请核对条件。');
      autoRepairProposal.current=preview.proposalToken;
      setAdjustmentPreview(preview);
      return await adoptPreview(preview,true);
    } catch (err) {
      if (current()) handleWorkflowError(err);
      return false;
    } finally {finishRequest(epoch);}
  },[routeRepairSessionKey,routeRepairRequiresReview,condition,itinerary,planNeedsRegeneration,busy,adjustmentPreview,saveReview,adoptionUncertain,undoUncertain,saveUncertain,beginRequest,finishRequest,isCurrentSession,handleWorkflowError,adoptPreview]);

  const undoRecompute = useCallback(async () => {
    if (!undoToken || !itinerary?.planReceipt || !getToken() || planNeedsRegeneration) return false;
    suggestionController.invalidate();
    adjustmentGeneration.current++;
    const epoch = beginRequest(), revision = ++conditionRevision.current;
    const current = () => isCurrentSession(epoch) && revision === conditionRevision.current;
    setError(null); setWorkflowError(null);
    try {
      const result = await apiEndpoints.undoRecompute({ undoToken, basePlanReceipt: itinerary.planReceipt, ...(itinerary.alongRouteContext ? {alongRouteContextId:itinerary.alongRouteContext.contextId} : {}) });
      if (!current()) return false;
      if (!result.afterPreference || !(result.planReceipt ?? result.after.planReceipt)) throw new Error('撤销响应不完整，请刷新条件后重新生成。');
      planConditionKey.current = planningConditionKey(result.afterPreference);
      setItinerary({ ...result.after, planReceipt: result.planReceipt ?? result.after.planReceipt, alongRouteContext: result.alongRouteContext });
      // Restore the manual/automatic baseline without immediately replaying cached repair quotes.
      const retainedRepairSession=routeRepairSessionKey ?? newId();
      setRouteRepairSessionKey(retainedRepairSession);attemptedRepairBatches.current.add(retainedRepairSession);
      autoRepairUndo.current=null;autoRepairProposal.current=null;
      setPreviousPlan(null); setUndoToken(null); setAdjustmentPreview(null); setSaveReview(null);
      setUndoUncertain(false);
      setLastChanges(result.changes); setSavedReceipt(null); setPlanDirty(true);
      acceptCondition({ preference: result.afterPreference, missing: [], conflicts: [] });
      setNotice('已撤销上次调整，路线已重新核算；当前方案未保存。');
      setNoticeSeverity(result.after.estimated || result.after.warnings.length || !result.after.validation.passed ? 'warning' : 'info');
      return true;
    } catch (err) {
      if (current()) { if (outcomeUncertain(err)) setUndoUncertain(true); handleWorkflowError(err); }
      return false;
    } finally { finishRequest(epoch); }
  }, [undoToken, itinerary,routeRepairSessionKey, planNeedsRegeneration, beginRequest, finishRequest, isCurrentSession, acceptCondition, handleWorkflowError, suggestionController]);

  /** 保存为新版本（乐观锁冲突不静默覆盖，交由 UI 选择）。 */
  const performSave = useCallback(
    async (expectedVersionNo?: number, reviewed?: SaveReview): Promise<SaveResult | null> => {
      if (undoUncertain) { setError('撤销结果尚未确认，请先重试撤销并同步，或刷新最新条件后重新生成。'); return null; }
      if (!getToken() || condition?.preference.status !== 'CONFIRMED' || !itinerary?.validation.passed || (itinerary.activities.length === 0 && !itinerary.routeStops?.length) || !itinerary.planReceipt || planNeedsRegeneration) {
        setError('请先确认条件并生成通过校验的行程，再保存版本');
        return null;
      }
      const blockedReason = tripSaveBlockReason(itinerary);
      if (blockedReason) {
        setError(blockedReason);
        return null;
      }
      if (reviewed && (!reviewed.canSave || !reviewed.reviewToken)) return null;
      const epoch = beginRequest(), revision = conditionRevision.current;
      const current = () => isCurrentSession(epoch) && revision === conditionRevision.current;
      setError(null); setWorkflowError(null);
      try {
        const payload: apiEndpoints.SaveTripPayload = reviewed?.reviewToken
          ? { reviewToken: reviewed.reviewToken, expectedVersionNo }
          : { planReceipt: itinerary.planReceipt, expectedVersionNo };
        const result = await apiEndpoints.saveTrip(payload);
        if (!current()) return null;
        if (result.status === 'REVIEW_REQUIRED') {
          saveExpectedVersion.current = expectedVersionNo;
          setSaveReview(result);
          setNotice(result.canSave ? '交通信息已变化，请核对后确认保存。' : '最新路线暂不能保存，请查看冲突或重新查询。');
          setNoticeSeverity('warning');
          return null;
        }
        if (reviewed) {
          suggestionController.invalidate();
          setItinerary(reviewed.refreshedPlan);
          setLastChanges(reviewed.changes);
        }
        setSaveReview(null); saveExpectedVersion.current = undefined;
        setSaveUncertain(false);
        setVersionConflict(false);
        setSavedReceipt(result);
        setPlanDirty(false);
        setNoticeSeverity(result.warnings?.length ? 'warning' : 'success');
        const savedMessage = result.created ? `已保存为 V${result.versionNo}` : `内容无变化，仍为 V${result.versionNo}`;
        setNotice([savedMessage, ...(result.warnings ?? [])].join('；'));
        // 保存后刷新「已保存安排」「最新查询结果」与版本列表
        latestRead.current += 1;
        versionsRead.current += 1;
        setLatestLoading(false); setVersionsLoading(false);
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
        if (err instanceof ApiError && err.code === ErrorCode.VERSION_CONFLICT && (err.data as { reason?: string } | undefined)?.reason === 'VERSION_CONFLICT') {
          // 版本冲突：不弹通用错误，改为让用户选择（刷新 / 强制新版本）
          setVersionConflict(true);
        } else {
          if (outcomeUncertain(err)) setSaveUncertain(true);
          handleWorkflowError(err, true);
        }
        return null;
      } finally {
        finishRequest(epoch);
      }
    },
    [condition, itinerary, planNeedsRegeneration, undoUncertain, beginRequest, finishRequest, isCurrentSession, handleAuthFailure, handleWorkflowError, suggestionController]
  );

  const persistTrip = useCallback(async (expectedVersionNo?: number) => performSave(expectedVersionNo, saveReview ?? undefined), [performSave, saveReview]);
  const acceptSaveReview = useCallback(async () => saveReview ? performSave(saveExpectedVersion.current, saveReview) : null, [performSave, saveReview]);
  const retrySaveReview = useCallback(async () => performSave(saveExpectedVersion.current), [performSave]);
  const discardSaveReview = useCallback(() => { if (saveUncertain) return; setSaveReview(null); setWorkflowError(null); saveExpectedVersion.current = undefined; }, [saveUncertain]);

  /** 读取最新行程（GET /trips/latest）。 */
  const loadLatest = useCallback(async () => {
    const epoch = sessionEpoch.current, request = ++latestRead.current;
    const current = () => isCurrentSession(epoch) && request === latestRead.current;
    setLatestLoading(true);
    try {
      const detail = await apiEndpoints.getLatestTrip(true);
      if (!current()) return;
      setLatestTrip(previous => previous && previous.version.versionNo > detail.version.versionNo ? previous : detail);
      setNotice(`已加载最新查询结果 V${detail.version.versionNo}`);
      setNoticeSeverity(detail.onlineStatus === 'unavailable' ? 'warning' : 'info');
    } catch (err) { if (current()) handleError(err); }
    finally { if (current()) setLatestLoading(false); }
  }, [isCurrentSession, handleError]);

  /** 读取版本列表。 */
  const loadVersions = useCallback(async () => {
    const epoch = sessionEpoch.current, request = ++versionsRead.current;
    const current = () => isCurrentSession(epoch) && request === versionsRead.current;
    setVersionsLoading(true);
    try {
      const list = await apiEndpoints.listTrips();
      if (current()) { setVersions(list.items); setVersionsError(null); }
    } catch (err) {
      if (current()) { handleError(err); setVersionsError('版本列表加载失败，请重试。'); }
    } finally { if (current()) setVersionsLoading(false); }
  }, [handleError, isCurrentSession]);

  /** 按版本 ID 读取详情。 */
  const prepareTripRouteRefresh=useCallback(async(versionId:string,options?:{isCurrent?:()=>boolean}):Promise<AlongRouteRefreshIntent>=>{
    const epoch=sessionEpoch.current,current=()=>isCurrentSession(epoch)&&(options?.isCurrent?.()??true);
    const cancelled=()=>Object.assign(new Error('会话或版本已变化，请重新选择行程'),{name:'AbortError'});
    if(!current())throw cancelled();
    try{
      if(!getToken())throw new ApiError(ErrorCode.UNAUTHORIZED,'请先登录后读取行程');
      const intent=await apiEndpoints.prepareAlongRouteRefreshIntent(versionId);
      if(!current())throw cancelled();return intent;
    }catch(error){if(!current())throw cancelled();const safe=routeReferenceError(error);if(isAuthError(safe))handleError(safe);throw safe;}
  },[isCurrentSession,handleError]);

  const loadTripById = useCallback(
    async (versionId: string,options?:{alongRouteRefreshIntent?:string;isCurrent?:()=>boolean}): Promise<TripDetail> => {
      const epoch = sessionEpoch.current,current=()=>isCurrentSession(epoch)&&(options?.isCurrent?.()??true);
      const cancelled=()=>Object.assign(new Error('会话或版本已变化，请重新选择行程'),{name:'AbortError'});
      if(!current())throw cancelled();
      try {
        const detail = await apiEndpoints.getTripById(versionId, true, options?.alongRouteRefreshIntent);
        if (!current()) throw cancelled();
        return detail;
      } catch (err) {
        if(!current())throw cancelled();
        const visibleError=options?routeReferenceError(err):err;
        handleError(visibleError);
        throw visibleError;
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
      conditionError,
      versionsError,
      messages,
      messagesHaveEarlier,
      loadingEarlierMessages,
      loadEarlierMessages,
      itinerary,
      routeRepairSessionKey,
      routeRepairRequiresReview,
      lastChanges,
      previousPlan,
      canUndo: Boolean(undoToken),
      adjustmentPreview,
      waypointSuggestions,
      waypointSuggestionPreview,
      adoptingAdjustment,
      saveReview,
      workflowError,
      adoptionUncertain,
      undoUncertain,
      saveUncertain,
      planNeedsRegeneration,
      savedTrip,
      savedReceipt,
      planDirty,
      latestTrip,
      versions,
      versionsLoading,
      latestLoading,
      busy,
      sending,
      error,
      notice,
      noticeSeverity,
      versionConflict,
      clearVersionConflict: () => setVersionConflict(false),
      clearError: () => setError(null),
      clearNotice: () => setNotice(null),
      bootstrap,
      refreshCondition,
      sendMessage,
      cancelDialog,
      saveField,
      saveRouteStops,
      applyEditorial,
      startNewJourney,
      queryWaypointSuggestions,
      previewWaypointSuggestion,
      ignoreWaypointSuggestions,
      removeWaypointSuggestion,
      confirmCondition,
      generate,
      recompute,
      adoptAdjustment,
      applyRouteRepairs,
      discardAdjustment,
      reconcileAdjustment,
      retryAdjustment,
      undoRecompute,
      persistTrip,
      acceptSaveReview,
      retrySaveReview,
      discardSaveReview,
      loadLatest,
      loadVersions,
      loadTripById,
      prepareTripRouteRefresh,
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
      conditionError,
      versionsError,
      messages,
      messagesHaveEarlier,
      loadingEarlierMessages,
      loadEarlierMessages,
      itinerary,
      routeRepairSessionKey,
      routeRepairRequiresReview,
      lastChanges,
      previousPlan,
      undoToken,
      adjustmentPreview,
      waypointSuggestions,
      waypointSuggestionPreview,
      adoptingAdjustment,
      saveReview,
      workflowError,
      adoptionUncertain,
      undoUncertain,
      saveUncertain,
      planNeedsRegeneration,
      savedTrip,
      savedReceipt,
      planDirty,
      latestTrip,
      versions,
      versionsLoading,
      latestLoading,
      busy,
      sending,
      error,
      notice,
      noticeSeverity,
      versionConflict,
      bootstrap,
      refreshCondition,
      sendMessage,
      cancelDialog,
      saveField,
      saveRouteStops,
      applyEditorial,
      startNewJourney,
      queryWaypointSuggestions,
      previewWaypointSuggestion,
      ignoreWaypointSuggestions,
      removeWaypointSuggestion,
      confirmCondition,
      generate,
      recompute,
      adoptAdjustment,
      applyRouteRepairs,
      discardAdjustment,
      reconcileAdjustment,
      retryAdjustment,
      undoRecompute,
      persistTrip,
      acceptSaveReview,
      retrySaveReview,
      discardSaveReview,
      loadLatest,
      loadVersions,
      loadTripById,
      prepareTripRouteRefresh,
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
