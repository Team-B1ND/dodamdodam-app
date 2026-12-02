package com.b1nd.dodam.student.widget

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener

internal data class AidWidgetApp(
  val appId: String,
  val name: String,
  val subtitle: String = "",
  val iconUrl: String? = null,
  val darkIconUrl: String? = null,
)

internal data class AidWidgetData(
  val apps: List<AidWidgetApp>,
  val selected: AidWidgetApp?,
  val needsAppSelection: Boolean,
)

private data class AidWidgetSelection(val appIds: JSONArray, val includeNewApps: Boolean)

/** Stores widget display metadata. Authentication stays in the app. */
internal object AidWidgetStore {
  private const val PREFERENCES = "dodam_aid_widgets"
  private const val APPS_KEY = "apps"
  private const val SELECTED_APPS_KEY = "selected_apps"

  fun preferences(context: Context): SharedPreferences =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)

  fun apps(context: Context): List<AidWidgetApp> = runCatching {
    parseApps(preferences(context).getString(APPS_KEY, "[]") ?: "[]")
  }.getOrDefault(emptyList())

  fun updateApps(context: Context, json: String) {
    val apps = parseApps(json)
    val serialized = JSONArray().apply {
      apps.forEach { app ->
        put(JSONObject()
          .put("appId", app.appId)
          .put("name", app.name)
          .put("subtitle", app.subtitle)
          .put("iconUrl", app.iconUrl)
          .put("darkIconUrl", app.darkIconUrl))
      }
    }.toString()
    val preferences = preferences(context)
    val editor = preferences.edit().putString(APPS_KEY, serialized)
    val names = apps.associate { it.appId to it.name }
    val manager = AppWidgetManager.getInstance(context)
    AidWidgetVariant.entries.asSequence()
      .flatMap { manager.getAppWidgetIds(it.component(context)).asSequence() }
      .forEach { widgetId ->
        val selectedId = preferences.getString(idKey(widgetId), null)
        names[selectedId]?.let { editor.putString(nameKey(widgetId), it) }
      }
    check(editor.commit()) { "AID service catalogue could not be saved" }
  }

  fun selection(context: Context, widgetId: Int): AidWidgetApp? = data(context, widgetId).selected

  fun settings(context: Context): String {
    val preferences = preferences(context)
    val selection = savedSelection(preferences)
    return JSONObject()
      .put("apps", JSONArray(preferences.getString(APPS_KEY, "[]") ?: "[]"))
      .put("selectedAppIds", selection?.appIds ?: JSONObject.NULL)
      .put("includeNewApps", selection?.includeNewApps == true)
      .toString()
  }

  fun setSelectedApps(context: Context, json: String) {
    val selection = parseSelection(json)
    val ids = selection.appIds
    for (index in 0 until ids.length()) {
      require((ids.get(index) as? String)?.isNotBlank() == true) { "Invalid AID service ID" }
    }
    val stored = if (selection.includeNewApps) {
      JSONObject().put("appIds", ids).put("includeNewApps", true).toString()
    } else {
      ids.toString()
    }
    check(preferences(context).edit().putString(SELECTED_APPS_KEY, stored).commit()) {
      "AID widget app selection could not be saved"
    }
  }

  private fun savedSelection(preferences: SharedPreferences): AidWidgetSelection? =
    preferences.getString(SELECTED_APPS_KEY, null)?.let { runCatching { parseSelection(it) }.getOrNull() }

  private fun parseSelection(json: String): AidWidgetSelection =
    when (val value = JSONTokener(json).nextValue()) {
      is JSONArray -> AidWidgetSelection(value, false)
      is JSONObject -> AidWidgetSelection(value.getJSONArray("appIds"), value.optBoolean("includeNewApps"))
      else -> error("Invalid AID widget selection")
    }

  fun data(context: Context, widgetId: Int): AidWidgetData {
    val preferences = preferences(context)
    val apps = apps(context)
    val appId = preferences.getString(idKey(widgetId), null)
    val storedName = preferences.getString(nameKey(widgetId), null)
    val selected = apps.firstOrNull { it.appId == appId }
      ?: if (appId != null && storedName != null) AidWidgetApp(appId, storedName) else null
    val selection = savedSelection(preferences)
    val ids = selection?.appIds?.takeIf { it.length() > 0 }
    val includeNewApps = selection?.includeNewApps == true
    val visibleApps = if (ids == null) {
      apps.sortedBy { it.appId != selected?.appId }
    } else {
      val remaining = apps.associateBy { it.appId }.toMutableMap()
      val ordered = (0 until ids.length()).mapNotNull { remaining.remove(ids.getString(it)) }
      if (includeNewApps) ordered + remaining.values else ordered
    }
    val needsAppSelection = !includeNewApps && ids != null && visibleApps.isEmpty() && apps.isNotEmpty()
    return AidWidgetData(visibleApps, selected, needsAppSelection)
  }

  // Glance keeps a composition alive after rendering; updateAll alone does not reload its data.
  fun observe(context: Context, widgetId: Int): Flow<AidWidgetData> = callbackFlow {
    val preferences = preferences(context)
    val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
      trySend(data(context, widgetId))
    }
    preferences.registerOnSharedPreferenceChangeListener(listener)
    trySend(data(context, widgetId))
    awaitClose { preferences.unregisterOnSharedPreferenceChangeListener(listener) }
  }.distinctUntilChanged()

  fun select(context: Context, widgetId: Int, app: AidWidgetApp?) {
    val editor = preferences(context).edit()
    if (app == null) {
      editor.remove(idKey(widgetId)).remove(nameKey(widgetId))
    } else {
      editor.putString(idKey(widgetId), app.appId).putString(nameKey(widgetId), app.name)
    }
    check(editor.commit()) { "AID widget selection could not be saved" }
  }

  fun delete(context: Context, widgetIds: IntArray) {
    val editor = preferences(context).edit()
    widgetIds.forEach { editor.remove(idKey(it)).remove(nameKey(it)) }
    editor.apply()
  }

  private fun parseApps(json: String): List<AidWidgetApp> {
    val array = JSONArray(json)
    val apps = linkedMapOf<String, AidWidgetApp>()
    for (index in 0 until array.length()) {
      val item = array.getJSONObject(index)
      val appId = item.getString("appId")
      val name = item.getString("name").trim()
      require(appId.isNotBlank() && name.isNotBlank()) { "AID service identifier and name are required" }
      apps[appId] = AidWidgetApp(appId, name, item.optString("subtitle"), item.iconUrl("iconUrl"), item.iconUrl("darkIconUrl"))
    }
    return apps.values.toList()
  }

  private fun JSONObject.iconUrl(key: String) = (opt(key) as? String)?.takeIf { it.isNotBlank() }

  private fun idKey(widgetId: Int) = "widget_${widgetId}_id"
  private fun nameKey(widgetId: Int) = "widget_${widgetId}_name"
}
