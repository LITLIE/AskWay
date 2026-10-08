# ProGuard / R8 规则（release 构建）
#
# 当前 release 使用 minifyEnabled false（不做混淆），以下规则作为「将来开启混淆」的预置，
# 覆盖高德 SDK / Retrofit+Gson / Room / OkHttp 的保留需求，避免反射相关类被裁剪。

# 保留行号（崩溃栈可读）
-keepattributes SourceFile,LineNumberTable
-keepattributes Signature
-keepattributes *Annotation*

# ---- 高德地图 SDK ----
-keep class com.amap.api.** { *; }
-keep class com.autonavi.** { *; }
-keep class com.loc.** { *; }
-dontwarn com.amap.api.**

# ---- Retrofit / OkHttp / Gson ----
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn retrofit2.**
-keepattributes RuntimeVisibleAnnotations,RuntimeVisibleParameterAnnotations,AnnotationDefault
-keep,allowobfuscation,allowshrinking interface retrofit2.Call
-keep,allowobfuscation,allowshrinking class retrofit2.Response
-keep,allowobfuscation,allowshrinking class kotlin.coroutines.Continuation
-keep class com.google.gson.** { *; }

# ---- 网络 DTO（Gson 反射需要保留字段名） ----
-keep class com.askway.app.data.dto.** { *; }

# ---- Room ----
-keep class androidx.room.** { *; }
-keep class com.askway.app.data.local.** { *; }

# ---- Kotlin 元数据 ----
-keep class kotlin.Metadata { *; }
