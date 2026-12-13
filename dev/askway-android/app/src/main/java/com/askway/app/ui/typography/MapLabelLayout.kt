package com.askway.app.ui.typography

data class GlyphRect(val left:Float,val top:Float,val right:Float,val bottom:Float) {
    init {require(listOf(left,top,right,bottom).all {it.isFinite()} && right>=left && bottom>=top)}
    fun contains(other:GlyphRect)=other.left>=left && other.top>=top && other.right<=right && other.bottom<=bottom
    fun overlaps(other:GlyphRect,gap:Float=0f)=left<other.right+gap && right>other.left-gap && top<other.bottom+gap && bottom>other.top-gap
}
data class MapLabelPlacement(val centerX:Float,val baseline:Float,val bounds:GlyphRect)

/** Finite whole-label alternatives; layout never changes the geographic marker anchor. */
object MapLabelLayout {
    fun place(textWidth:Float,ascent:Float,descent:Float,anchor:GlyphRect,viewport:GlyphRect,
              occupied:List<GlyphRect>,gap:Float):MapLabelPlacement? {
        require(textWidth.isFinite() && textWidth>=0 && ascent.isFinite() && descent.isFinite() && descent>=ascent)
        require(gap.isFinite() && gap>=0)
        if(textWidth>viewport.right-viewport.left)return null
        val x=((anchor.left+anchor.right)/2f).coerceIn(viewport.left+textWidth/2f,viewport.right-textWidth/2f)
        for(baseline in listOf(anchor.top-gap-descent,anchor.bottom+gap-ascent)) {
            val bounds=GlyphRect(x-textWidth/2f,baseline+ascent,x+textWidth/2f,baseline+descent)
            if(viewport.contains(bounds) && occupied.none {bounds.overlaps(it,gap)})
                return MapLabelPlacement(x,baseline,bounds)
        }
        return null
    }
}
