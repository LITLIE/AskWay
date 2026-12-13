package com.askway.app.ui.typography

import com.askway.app.R
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import org.junit.Assert.*
import org.junit.Test

/** Real tree traversal with platform substitutes; no Android rendering claim. */
class TypographyTreeTest {
    private class Node(override var textRole:TextRole?=null,val ownsChildren:Boolean=false):TypographyNode {
        val nodes=mutableListOf<Node>()
        override val children:List<TypographyNode> get()=nodes
        var pixels=0f
        var input="尚未提交的合成文本";var selection=3 to 5;var scroll=100
        var configuration=0
        val queries=mutableListOf<Int>();val styles=mutableListOf<TextScale>()
        override fun dimensionPixels(resourceId:Int):Float {
            queries.add(resourceId)
            if(configuration==1)return 71.375f
            return when(resourceId) {
                R.dimen.text_body_small->13.25f;R.dimen.text_body_standard->14.125f;R.dimen.text_body_large->17.625f
                R.dimen.text_title_large->23.75f;R.dimen.text_emphasis_large->50.25f
                else->error("Unexpected resource identity")
            }
        }
        override fun setTextPixels(pixels:Float) {this.pixels=pixels}
        override fun applyComponentStyle(scale:TextScale):Boolean {if(ownsChildren)styles.add(scale);return ownsChildren}
    }
    @Test fun currentHiddenAndOpenDialogTreesUpdateInputsWithoutReplacingTheirState() {
        val pref=TextScalePreference(TextScale.STANDARD){};val scope=CoroutineScope(SupervisorJob()+Dispatchers.Unconfined)
        val inputs=List(3){Node(TextRole.BODY)};val roots=inputs.map {input->Node().apply {nodes.add(input)}}
        val identities=roots.toList();val before=inputs.map {Triple(it.input,it.selection,it.scroll)}
        val bindings=roots.map {root->TypographyBinding(pref.changes,scope){TypographyTree.apply(root,it)}}
        try {
            assertEquals(listOf(14.125f,14.125f,14.125f),inputs.map {it.pixels})
            pref.select(TextScale.SMALL);assertEquals(listOf(13.25f,13.25f,13.25f),inputs.map {it.pixels})
            pref.select(TextScale.LARGE);assertEquals(listOf(17.625f,17.625f,17.625f),inputs.map {it.pixels})
            assertEquals(before,inputs.map {Triple(it.input,it.selection,it.scroll)})
            roots.forEachIndexed {i,node->assertSame(identities[i],node)}
        } finally {bindings.forEach {it.close()};scope.cancel()}
    }
    @Test fun laterDialogAndReusedRowsReadTheCurrentTierAndChangedRole() {
        val pref=TextScalePreference(TextScale.SMALL){};pref.select(TextScale.LARGE)
        val late=Node(TextRole.TITLE);TypographyTree.apply(late,pref.current);assertEquals(23.75f,late.pixels,0f)
        val row=Node(TextRole.BODY);TypographyTree.apply(row,pref.current);assertEquals(17.625f,row.pixels,0f)
        row.textRole=TextRole.EMPHASIS;TypographyTree.apply(row,pref.current)
        assertEquals(50.25f,row.pixels,0f);assertEquals(listOf(R.dimen.text_body_large,R.dimen.text_emphasis_large),row.queries)
    }
    @Test fun newChildrenAndConfigurationUseFreshPlatformPixels() {
        val root=Node();val first=Node(TextRole.BODY);root.nodes.add(first)
        TypographyTree.apply(root,TextScale.LARGE);assertEquals(17.625f,first.pixels,0f)
        val new=Node(TextRole.TITLE);root.nodes.add(new);TypographyTree.apply(root,TextScale.LARGE);assertEquals(23.75f,new.pixels,0f)
        first.configuration=1;TypographyTree.apply(root,TextScale.LARGE);assertEquals(71.375f,first.pixels,0f)
    }
    @Test fun componentStylesKeepOwnedLabelsOutOfGenericBodyTraversal() {
        val label=Node(TextRole.BODY);val component=Node(ownsChildren=true).apply {nodes.add(label)}
        TypographyTree.apply(component,TextScale.LARGE)
        assertEquals(listOf(TextScale.LARGE),component.styles);assertTrue(label.queries.isEmpty());assertEquals(0f,label.pixels,0f)
    }
}
