package com.askway.app.content

import android.content.Context
import android.graphics.*
import android.view.View
/** Original vector-like editorial illustration; no third-party photographs or cached assets. */
class ContentCoverView(context:Context,private val kind:String):View(context){
 private val paint=Paint(Paint.ANTI_ALIAS_FLAG)
 override fun onMeasure(w:Int,h:Int){super.onMeasure(w,h);setMeasuredDimension(MeasureSpec.getSize(w), (128*resources.displayMetrics.density).toInt())}
 override fun onDraw(c:Canvas){super.onDraw(c);val w=width.toFloat();val h=height.toFloat();paint.shader=LinearGradient(0f,0f,w,h,intArrayOf(Color.rgb(8,45,61),Color.rgb(11,110,153)),null,Shader.TileMode.CLAMP);c.drawRoundRect(0f,0f,w,h,24f,24f,paint);paint.shader=null;paint.color=Color.rgb(232,163,61);c.drawCircle(w*.8f,h*.3f,h*.12f,paint);paint.color=Color.rgb(214,234,236);val p=Path();if(kind=="island"){p.moveTo(w*.2f,h*.78f);p.cubicTo(w*.2f,h*.28f,w*.4f,h*.14f,w*.48f,h*.78f);p.close();c.drawPath(p,paint);p.reset();p.moveTo(w*.5f,h*.78f);p.cubicTo(w*.53f,h*.42f,w*.67f,h*.3f,w*.7f,h*.78f);p.close()}else if(kind=="city"){p.moveTo(w*.14f,h*.73f);p.lineTo(w*.14f,h*.42f);p.lineTo(w*.55f,h*.27f);p.lineTo(w*.72f,h*.48f);p.lineTo(w*.72f,h*.73f);p.close()}else{p.moveTo(w*.1f,h*.78f);p.cubicTo(w*.4f,h*.9f,w*.3f,h*.54f,w*.66f,h*.68f);p.lineTo(w,h);p.lineTo(0f,h);p.close()};c.drawPath(p,paint);paint.style=Paint.Style.STROKE;paint.strokeWidth=3*resources.displayMetrics.density;paint.color=Color.argb(115,255,255,255);for(i in 0..1){val wave=Path();wave.moveTo(0f,h*(.84f+i*.07f));wave.cubicTo(w*.3f,h*(.68f+i*.07f),w*.6f,h*(1f+i*.07f),w,h*(.8f+i*.07f));c.drawPath(wave,paint)};paint.style=Paint.Style.FILL}
}
