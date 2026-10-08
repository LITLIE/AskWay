package com.askway.app.data.dto

/** 注册请求体（POST /api/auth/register）。 */
data class RegisterRequest(
    val account: String,
    val password: String,
    val nickname: String
)

/** 登录请求体（POST /api/auth/login）。 */
data class LoginRequest(
    val account: String,
    val password: String
)

/** 用户公开信息（后端 User）。 */
data class UserDto(
    val userId: String = "",
    val account: String = "",
    val nickname: String = "",
    val createdAt: String = ""
)

/** 登录/注册成功返回的会话（后端 Session）。 */
data class SessionDto(
    val token: String = "",
    val user: UserDto = UserDto()
)

/** 健康检查返回（GET /api/health）。 */
data class HealthDto(
    val status: String = "",
    val service: String = "",
    val version: String = "",
    val nodeEnv: String = "",
    val mapProvider: String = "",
    val modelAvailable: Boolean = false,
    val timestamp: String = ""
)
