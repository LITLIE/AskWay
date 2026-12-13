package com.askway.app.ui.typography

/** Platform boundary only; each node reads its current Resources. */
interface TypographyNode {
    val textRole: TextRole?
    val children: List<TypographyNode>
    fun dimensionPixels(resourceId: Int): Float
    fun setTextPixels(pixels: Float)
    fun applyComponentStyle(scale: TextScale): Boolean = false
}
object TypographyTree {
    fun apply(root: TypographyNode, scale: TextScale) {
        if (root.applyComponentStyle(scale)) return
        root.textRole?.let { role ->
            root.setTextPixels(TypographyResources.px(scale, role, root::dimensionPixels))
        }
        root.children.forEach { apply(it, scale) }
    }
}
