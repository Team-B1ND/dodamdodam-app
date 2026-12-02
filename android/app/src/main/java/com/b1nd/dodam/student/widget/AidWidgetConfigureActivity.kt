package com.b1nd.dodam.student.widget

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.content.SharedPreferences
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Build
import android.os.Bundle
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.Window
import android.view.WindowInsets
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.Button
import android.widget.CheckBox
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.glance.appwidget.GlanceAppWidgetManager
import com.b1nd.dodam.student.MainActivity
import com.b1nd.dodam.student.R
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** The launcher owns this flow; only a saved selection returns RESULT_OK. */
class AidWidgetConfigureActivity : Activity() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
  private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
  private var selectedAppId: String? = null
  private var saving = false
  private var errorMessage: String? = null
  private var iconJob: Job? = null
  private lateinit var content: LinearLayout
  private lateinit var saveButton: Button
  private val choices = mutableMapOf<String, CheckBox>()
  private val dark get() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
  private val surface get() = getColor(R.color.widget_background_normal)
  private val primary get() = getColor(R.color.widget_primary)
  private val labelColor get() = getColor(R.color.widget_label_normal)
  private val secondaryLabel get() = getColor(R.color.widget_label_alternative)
  private val preferenceListener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
    runOnUiThread {
      if (!isFinishing && !isDestroyed && !saving) render()
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    requestWindowFeature(Window.FEATURE_NO_TITLE)
    widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    setResult(RESULT_CANCELED, resultIntent())
    if (!hasValidWidget()) {
      finish()
      return
    }
    selectedAppId = if (savedInstanceState != null) savedInstanceState.getString("selectedAppId")
      else AidWidgetStore.selection(this, widgetId)?.appId

    @Suppress("DEPRECATION")
    window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
      View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
      (if (dark) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) or
      (if (!dark && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) window.setDecorFitsSystemWindows(false)

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setBackgroundColor(getColor(R.color.widget_background_neutral))
      setOnApplyWindowInsetsListener { view, insets ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
          view.setPadding(dp(16) + bars.left, bars.top, dp(16) + bars.right, dp(16) + bars.bottom)
        } else {
          @Suppress("DEPRECATION")
          view.setPadding(dp(16) + insets.systemWindowInsetLeft, insets.systemWindowInsetTop,
            dp(16) + insets.systemWindowInsetRight, dp(16) + insets.systemWindowInsetBottom)
        }
        insets
      }
    }
    root.addView(header(), LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(56)))
    content = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(0, dp(12), 0, dp(12))
    }
    root.addView(ScrollView(this).apply { addView(content) },
      LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f))
    saveButton = filledButton(R.string.aid_widget_configure_save) { saveSelection() }
    root.addView(saveButton, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(48)))
    setContentView(root)
    root.requestApplyInsets()
    render()
  }

  override fun onSaveInstanceState(outState: Bundle) {
    outState.putString("selectedAppId", selectedAppId)
    super.onSaveInstanceState(outState)
  }

  override fun onStart() {
    super.onStart()
    if (::content.isInitialized) AidWidgetStore.preferences(this).registerOnSharedPreferenceChangeListener(preferenceListener)
  }

  override fun onResume() {
    super.onResume()
    if (::content.isInitialized && !saving) render()
  }

  override fun onStop() {
    AidWidgetStore.preferences(this).unregisterOnSharedPreferenceChangeListener(preferenceListener)
    super.onStop()
  }

  override fun onDestroy() {
    scope.cancel()
    super.onDestroy()
  }

  private fun header() = LinearLayout(this).apply {
    gravity = Gravity.CENTER_VERTICAL
    addView(ImageButton(this@AidWidgetConfigureActivity).apply {
      contentDescription = getString(R.string.aid_widget_configure_back)
      setImageResource(R.drawable.aid_widget_back)
      background = RippleDrawable(ColorStateList.valueOf(0x220083F0), null, rounded(Color.WHITE, 8))
      setOnClickListener { if (!saving) finish() }
    }, LinearLayout.LayoutParams(dp(48), dp(48)).apply { marginStart = -dp(12) })
    addView(label(getString(R.string.aid_widget_configure_title), 18f, bold = true))
  }

  private fun render() {
    iconJob?.cancel()
    content.removeAllViews()
    choices.clear()
    val apps = AidWidgetStore.apps(this)
    content.addView(label(getString(R.string.aid_widget_configure_description), 13f, color = secondaryLabel).apply {
      setPadding(0, 0, 0, dp(12))
    })
    errorMessage?.let { message ->
      content.addView(label(message, 13f, color = secondaryLabel).apply {
        accessibilityLiveRegion = View.ACCESSIBILITY_LIVE_REGION_POLITE
        setPadding(0, 0, 0, dp(12))
      })
    }
    if (apps.isEmpty()) {
      content.addView(label(getString(R.string.aid_widget_empty_catalogue), 14f, color = secondaryLabel).apply {
        setPadding(0, 0, 0, dp(16))
      })
      content.addView(filledButton(R.string.aid_widget_open_app) {
        // Back returns here once the app has refreshed the catalogue.
        startActivity(Intent(this, MainActivity::class.java)
          .setAction(Intent.ACTION_MAIN)
          .addCategory(Intent.CATEGORY_LAUNCHER)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(48)))
      reflectSelection()
      return
    }

    val card = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      background = rounded(surface, 18)
      clipToOutline = true
    }
    content.addView(card, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    val icons = apps.mapIndexed { index, app ->
      if (index > 0) card.addView(View(this).apply {
        setBackgroundColor(if (dark) 0xFF393A3A.toInt() else 0xFFE6E6E7.toInt())
      }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1)).apply {
        marginStart = dp(16)
        marginEnd = dp(16)
      })
      addAppRow(card, app)
    }
    reflectSelection()
    iconJob = scope.launch {
      apps.zip(icons).forEach { (app, image) ->
        launch {
          val bitmap = app.darkIconUrl?.takeIf { dark }?.let { AidWidgetIcons.load(applicationContext, it) }
            ?: app.iconUrl?.let { AidWidgetIcons.load(applicationContext, it) }
          if (bitmap != null) image.setImageBitmap(bitmap)
        }
      }
    }
  }

  private fun addAppRow(parent: LinearLayout, app: AidWidgetApp): ImageView {
    val image = ImageView(this).apply {
      background = rounded(if (dark) 0xFF454646.toInt() else 0xFFE6E6E7.toInt(), 14)
      clipToOutline = true
      scaleType = ImageView.ScaleType.CENTER_CROP
    }
    val check = CheckBox(this).apply {
      isClickable = false
      isFocusable = false
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
      buttonTintList = null
      buttonDrawable = StateListDrawable().apply {
        addState(intArrayOf(android.R.attr.state_checked), getDrawable(R.drawable.aid_widget_check_on))
        addState(intArrayOf(), rounded(Color.TRANSPARENT, 4).apply {
          setSize(dp(18), dp(18))
          setStroke(dp(2), secondaryLabel)
        })
      }
    }
    choices[app.appId] = check
    val row = LinearLayout(this).apply {
      gravity = Gravity.CENTER_VERTICAL
      minimumHeight = dp(68)
      setPadding(dp(16), dp(12), dp(12), dp(12))
      background = RippleDrawable(ColorStateList.valueOf(0x220083F0), null, rounded(Color.WHITE, 0))
      isFocusable = true
      contentDescription = if (app.subtitle.isBlank()) app.name else "${app.name}, ${app.subtitle}"
      accessibilityDelegate = object : View.AccessibilityDelegate() {
        override fun onInitializeAccessibilityNodeInfo(host: View, info: AccessibilityNodeInfo) {
          super.onInitializeAccessibilityNodeInfo(host, info)
          info.className = android.widget.RadioButton::class.java.name
          info.isCheckable = true
          info.isChecked = check.isChecked
        }
      }
      setOnClickListener {
        if (!saving) {
          selectedAppId = app.appId
          reflectSelection()
        }
      }
      addView(image, LinearLayout.LayoutParams(dp(44), dp(44)))
      addView(LinearLayout(this@AidWidgetConfigureActivity).apply {
        orientation = LinearLayout.VERTICAL
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        addView(label(app.name, 16f, bold = true))
        if (app.subtitle.isNotBlank()) addView(label(app.subtitle, 13f, color = secondaryLabel).apply {
          maxLines = 1
          ellipsize = TextUtils.TruncateAt.END
        })
      }, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
        marginStart = dp(12)
        marginEnd = dp(8)
      })
      addView(check, LinearLayout.LayoutParams(dp(40), dp(40)))
    }
    parent.addView(row, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    return image
  }

  private fun reflectSelection() {
    choices.forEach { (id, check) -> check.isChecked = id == selectedAppId }
    saveButton.isEnabled = !saving && selectedAppId in choices
    saveButton.alpha = if (saveButton.isEnabled) 1f else .45f
    saveButton.setText(if (saving) R.string.aid_widget_saving else R.string.aid_widget_configure_save)
  }

  private fun saveSelection() {
    val appId = selectedAppId ?: return
    if (saving || appId !in choices) return
    if (!hasValidWidget()) {
      finish()
      return
    }
    saving = true
    errorMessage = null
    reflectSelection()

    scope.launch {
      try {
        withContext(Dispatchers.IO) {
          val currentApp = AidWidgetStore.apps(applicationContext).firstOrNull { it.appId == appId }
            ?: error("The selected AID service is no longer available")
          val previous = AidWidgetStore.selection(applicationContext, widgetId)
          AidWidgetStore.select(applicationContext, widgetId, currentApp)
          try {
            val glanceId = GlanceAppWidgetManager(applicationContext).getGlanceIdBy(widgetId)
            AidWidget.resetPage(applicationContext, glanceId)
            AidWidget().update(applicationContext, glanceId)
          } catch (error: Exception) {
            AidWidgetStore.select(applicationContext, widgetId, previous)
            throw error
          }
        }
        setResult(RESULT_OK, resultIntent())
        finish()
      } catch (error: CancellationException) {
        throw error
      } catch (error: Exception) {
        saving = false
        errorMessage = getString(R.string.aid_widget_save_error)
        render()
      }
    }
  }

  private fun filledButton(textRes: Int, onClick: () -> Unit) = Button(this).apply {
    setText(textRes)
    isAllCaps = false
    textSize = 16f
    setTextColor(Color.WHITE)
    setTypeface(typeface, Typeface.BOLD)
    minHeight = dp(48)
    stateListAnimator = null
    background = RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), rounded(primary, 12), null)
    setOnClickListener { onClick() }
  }

  private fun rounded(color: Int, radius: Int) = GradientDrawable().apply {
    setColor(color)
    cornerRadius = dp(radius).toFloat()
  }

  private fun label(value: String, size: Float, bold: Boolean = false, color: Int = labelColor) = TextView(this).apply {
    text = value
    textSize = size
    setTextColor(color)
    if (bold) setTypeface(typeface, Typeface.BOLD)
  }

  private fun hasValidWidget(): Boolean = widgetId != AppWidgetManager.INVALID_APPWIDGET_ID &&
    AidWidgetVariant.of(this, widgetId) != null

  private fun resultIntent() = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
}
