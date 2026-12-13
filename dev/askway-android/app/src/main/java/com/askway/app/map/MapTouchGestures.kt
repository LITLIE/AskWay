package com.askway.app.map

/** Interprets native touch samples only; camera animations never enter this recognizer. */
class MapTouchGestures(private val touchSlop: Float,private val doubleTapSlop: Float,
    private val doubleTapTimeoutMillis: Long,private val longPressTimeoutMillis: Long) {
    enum class Action { DOWN, UP, MOVE, POINTER_DOWN, CANCEL }
    private var downX=0f
    private var downY=0f
    private var downTime=0L
    private var contact=false
    private var eligibleTap=false
    private var reported=false
    private var previousTapTime: Long?=null
    private var previousTapX=0f
    private var previousTapY=0f
    private fun close(x: Float,y: Float,otherX: Float,otherY: Float,slop: Float): Boolean {
        val dx=x-otherX; val dy=y-otherY
        return dx*dx+dy*dy<=slop*slop
    }
    fun onTouch(action: Action,x: Float,y: Float,eventMillis: Long,pointerCount: Int): Boolean {
        return when(action) {
            Action.DOWN -> {
                val doubleTap=previousTapTime?.let { eventMillis-it in 0..doubleTapTimeoutMillis &&
                    close(x,y,previousTapX,previousTapY,doubleTapSlop) } == true
                previousTapTime=null; downX=x; downY=y; downTime=eventMillis; contact=true
                reported=doubleTap || pointerCount>1; eligibleTap=!reported
                reported
            }
            Action.MOVE,Action.POINTER_DOWN -> {
                val gesture=contact && (action==Action.POINTER_DOWN || pointerCount>1 || !close(x,y,downX,downY,touchSlop))
                if(gesture) {
                    eligibleTap=false; previousTapTime=null
                    if(!reported) { reported=true; true } else false
                } else false
            }
            Action.UP -> {
                if(contact && eligibleTap && eventMillis-downTime in 0..longPressTimeoutMillis && close(x,y,downX,downY,touchSlop)) {
                    previousTapTime=eventMillis; previousTapX=x; previousTapY=y
                } else previousTapTime=null
                contact=false; false
            }
            Action.CANCEL -> { reset(); false }
        }
    }
    fun reset() { contact=false; eligibleTap=false; reported=false; previousTapTime=null }
}
