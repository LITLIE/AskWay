package com.askway.app.ui.typography

data class GlyphFrame(val width:Int,val height:Int,val centerX:Float,val baseline:Float) {
    companion object {
        fun measure(advance:Float,ascent:Float,descent:Float,padding:Float,minimum:Float):GlyphFrame {
            require(advance.isFinite() && ascent.isFinite() && descent.isFinite() && descent>=ascent)
            require(padding.isFinite() && padding>=0 && minimum.isFinite() && minimum>0)
            val width=kotlin.math.ceil(maxOf(minimum,advance+padding*2)).toInt()
            val height=kotlin.math.ceil(maxOf(minimum,descent-ascent+padding*2)).toInt()
            return GlyphFrame(width,height,width/2f,(height-(descent-ascent))/2f-ascent)
        }
    }
}

/** A measured visual plate centered inside an independently sized bitmap region. */
data class GlyphDrawFrame(val bitmap:GlyphFrame,val content:GlyphFrame,val left:Float,val top:Float) {
    companion object {
        fun measure(advance:Float,ascent:Float,descent:Float,padding:Float,visualMinimum:Float,bitmapMinimum:Float):GlyphDrawFrame {
            require(bitmapMinimum>=visualMinimum)
            val bitmap=GlyphFrame.measure(advance,ascent,descent,padding,bitmapMinimum)
            val content=GlyphFrame.measure(advance,ascent,descent,padding,visualMinimum)
            return GlyphDrawFrame(bitmap,content,(bitmap.width-content.width)/2f,(bitmap.height-content.height)/2f)
        }
    }
}
