package com.askway.app.data.dto

import com.google.gson.TypeAdapter
import com.google.gson.annotations.JsonAdapter
import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import com.google.gson.stream.JsonWriter
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/** Deserialization-only ephemeral permission. It cannot serialize or print its opaque token. */
@JsonAdapter(VersionRefreshIntentAdapter::class)
class VersionRefreshIntentDto(intentToken:String?=null, expiresAt:String?=null) {
    @Transient private val token=intentToken?.takeIf {it.length in 16..128 && it.all {c->c.isLetterOrDigit()||c=='-'||c=='_'}}
    @Transient private val expiry=expiresAt?.takeIf {it.length<=128}
    internal fun validTransportToken(nowMillis:Long):String? {
        val value=expiry ?: return null
        if(!Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{3})?Z$").matches(value))return null
        // API24 has no java.time and the application does not enable core-library desugaring.
        val pattern=if(value.contains('.')) "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'" else "yyyy-MM-dd'T'HH:mm:ss'Z'"
        val format=SimpleDateFormat(pattern,Locale.US).apply {isLenient=false;timeZone=TimeZone.getTimeZone("UTC")}
        val expires=try {format.parse(value)?.time ?: return null}catch(_:Exception){return null}
        return token?.takeIf {expires>nowMillis}
    }
    override fun toString()="VersionRefreshIntentDto"
}

class VersionRefreshIntentAdapter : TypeAdapter<VersionRefreshIntentDto>() {
    override fun read(reader:JsonReader):VersionRefreshIntentDto {
        if(reader.peek()!=JsonToken.BEGIN_OBJECT){reader.skipValue();return VersionRefreshIntentDto()}
        var token:String?=null;var expiry:String?=null;reader.beginObject()
        while(reader.hasNext())when(reader.nextName()) {
            "intentToken" -> if(reader.peek()==JsonToken.STRING)token=reader.nextString().takeIf {it.length<=128}else reader.skipValue()
            "expiresAt" -> if(reader.peek()==JsonToken.STRING)expiry=reader.nextString().takeIf {it.length<=128}else reader.skipValue()
            else -> reader.skipValue()
        }
        reader.endObject();return VersionRefreshIntentDto(token,expiry)
    }
    override fun write(writer:JsonWriter,value:VersionRefreshIntentDto?) {writer.beginObject();writer.endObject()}
}
