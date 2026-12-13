package com.askway.app.ui.typography

import android.content.Context
import android.util.AttributeSet
import androidx.appcompat.widget.AppCompatTextView
import androidx.appcompat.widget.AppCompatCheckedTextView
import androidx.appcompat.widget.AppCompatEditText
import com.google.android.material.theme.MaterialComponentsViewInflater

/** Framework list rows and EditText error PopupWindows have windows outside Activity/Dialog trees. */
class TypographyViewInflater : MaterialComponentsViewInflater() {
    override fun createTextView(context:Context,attrs:AttributeSet):AppCompatTextView =
        super.createTextView(context,attrs).also {AppTypography.bindLeaf(it)}
    override fun createCheckedTextView(context:Context,attrs:AttributeSet):AppCompatCheckedTextView =
        super.createCheckedTextView(context,attrs).also {AppTypography.bindLeaf(it)}
    override fun createEditText(context:Context,attrs:AttributeSet):AppCompatEditText =
        super.createEditText(context,attrs).also {AppTypography.bindLeaf(it)}
}
