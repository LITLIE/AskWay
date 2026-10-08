package com.askway.app.data.dto

/**
 * 统一响应体（对应后端 §5.2：{code, message, data}）。
 *
 * 约定：
 *   - code = 0 表示成功；非 0 为业务/系统错误码（见 §5.3）
 *   - HTTP 状态码与 code 语义分离
 *
 * @param T data 载荷类型
 */
data class ApiResponse<T>(
    val code: Int = -1,
    val message: String = "",
    val data: T? = null
)
