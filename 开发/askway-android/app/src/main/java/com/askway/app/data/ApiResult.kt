package com.askway.app.data

/**
 * ApiResult —— 网络调用统一结果封装。
 *
 * 区分三层结果：
 *   - [Success]：业务 code = 0，携带 data
 *   - [Business]：业务 code ≠ 0（如 1002/1004/1003/4001），携带可读 message 与 code
 *   - [Transport]：传输层失败（无网络/超时/解析异常），携带可读原因
 *
 * 便于上层 Fragment 用 when 统一处理，不抛异常、不崩溃。
 */
sealed class ApiResult<out T> {

    /** 成功（code = 0）。 */
    data class Success<T>(val data: T) : ApiResult<T>()

    /** 业务失败（code ≠ 0）。 */
    data class Business(val code: Int, val message: String) : ApiResult<Nothing>()

    /** 传输层失败（无网络/超时/解析失败等）。 */
    data class Transport(val message: String, val cause: Throwable? = null) : ApiResult<Nothing>()
}

/** 业务错误码（对应后端 §5.3）。 */
object ErrorCodes {
    const val OK = 0
    const val VALIDATION_FAILED = 1001
    const val UNAUTHORIZED = 1002
    const val FORBIDDEN = 1003
    const val NOT_FOUND = 1004
    const val CONDITION_MISSING = 2001
    const val CONDITION_CONFLICT = 2002
    const val NO_FEASIBLE_PLAN = 3001
    const val SOLVE_TIMEOUT_NO_CANDIDATE = 3002
    const val SOLVE_TIMEOUT_WITH_CANDIDATE = 3003
    const val VERSION_CONFLICT = 4001
    const val AMAP_FAILED = 5001
    const val MODEL_UNAVAILABLE = 5002
    const val INTERNAL_ERROR = 5000
}
