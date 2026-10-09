/**
 * modules/map/cache.ts —— 进程内 LRU 缓存（RK8：高德限流对策）
 *
 * 🔴 合规声明：
 *   本缓存**仅存在于进程内存**，随进程退出即消失；**绝不落库、不写盘、不做持久化**。
 *   业务库（SQLite）只存自有数据（景点/讲解/用户/条件/行程），高德返回数据零落库。
 *
 * 作用：
 *   1. 降低对高德接口的调用频次，规避 QPS 限流（错误码 10021）；
 *   2. 对同一坐标对/查询，让重复规划复现一致结果，削弱因偶发降级导致的行程序号漂移。
 *
 * 说明：仅缓存**高德成功返回**的结果；降级得到的本地估算值不入缓存，
 *       以便后续请求仍可重试高德、并在恢复后自动回填真实数据。
 */

/** 带容量的 LRU（最近最少使用）缓存。 */
export class LruCache<V> {
  /** 内部有序表：Map 的迭代顺序即插入顺序，末尾为最近使用。 */
  private readonly store = new Map<string, { value: V; expireAt: number }>();

  /**
   * @param maxSize 最大条目数（超出淘汰最久未使用者）
   * @param ttlMs 存活时间（毫秒）；<=0 表示不过期
   */
  constructor(private readonly maxSize: number, private readonly ttlMs: number) {}

  /**
   * 读取缓存。
   * @param key 键
   * @returns 命中值或 undefined
   */
  public get(key: string): V | undefined {
    const hit = this.store.get(key);
    if (!hit) return undefined;
    if (hit.expireAt !== 0 && Date.now() > hit.expireAt) {
      this.store.delete(key);
      return undefined;
    }
    // LRU：命中后置为最近使用
    this.store.delete(key);
    this.store.set(key, hit);
    return hit.value;
  }

  /**
   * 写入缓存。
   * @param key 键
   * @param value 值
   */
  public set(key: string, value: V): void {
    if (this.store.has(key)) this.store.delete(key);
    if (this.store.size >= this.maxSize) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expireAt: this.ttlMs > 0 ? Date.now() + this.ttlMs : 0 });
  }

  /** 当前条目数。 */
  public get size(): number {
    return this.store.size;
  }

  /** 清空缓存。 */
  public clear(): void {
    this.store.clear();
  }
}
