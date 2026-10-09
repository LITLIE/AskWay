/** One wall-clock deadline bounds every geocode and route wait, even for non-cooperative providers. */
export class SolveDeadlineError extends Error {
  constructor() { super('行程求解已到截止时间'); this.name = 'SolveDeadlineError'; }
}
export function checkDeadline(deadlineMs: number): void {
  if (Date.now() >= deadlineMs) throw new SolveDeadlineError();
}
export async function withinDeadline<T>(deadlineMs: number, operation: (signal: AbortSignal) => Promise<T>): Promise<T> {
  checkDeadline(deadlineMs);
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_, reject) => {
    timer = setTimeout(() => { controller.abort(); reject(new SolveDeadlineError()); }, Math.max(1, deadlineMs - Date.now()));
  });
  try {
    const result = await Promise.race([Promise.resolve().then(() => operation(controller.signal)), expired]);
    checkDeadline(deadlineMs);
    return result;
  } finally { if (timer) clearTimeout(timer); }
}
