package com.b1nd.dodam.student.widget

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
    check(preferences(context).edit().putString(APPS_KEY, serialized).commit()) {
      "AID service catalogue could not be saved"
    }
  }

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

  fun data(context: Context): AidWidgetData {
    val apps = apps(context)
    val selection = savedSelection(preferences(context))
    val ids = selection?.appIds?.takeIf { it.length() > 0 }
    val includeNewApps = selection?.includeNewApps == true
    val visibleApps = if (ids == null) {
      apps
    } else {
      val remaining = apps.associateBy { it.appId }.toMutableMap()
      val ordered = (0 until ids.length()).mapNotNull { remaining.remove(ids.getString(it)) }
      if (includeNewApps) ordered + remaining.values else ordered
    }
    val needsAppSelection = !includeNewApps && ids != null && visibleApps.isEmpty() && apps.isNotEmpty()
    return AidWidgetData(visibleApps, needsAppSelection)
  }

  // Glance keeps a composition alive after rendering; updateAll alone does not reload its data.
  fun observe(context: Context): Flow<AidWidgetData> = callbackFlow {
    val preferences = preferences(context)
    val listener = SharedPreferences.OnSharedPreferenceChangeListener { _, _ ->
      trySend(data(context))
    }
    preferences.registerOnSharedPreferenceChangeListener(listener)
    trySend(data(context))
    awaitClose { preferences.unregisterOnSharedPreferenceChangeListener(listener) }
  }.distinctUntilChanged()

  private fun parseApps(json: String): List<AidWidgetApp> {
    val array = JSONArray(json)
    val apps = linkedMapOf<String, AidWidgetApp>()
    for (index in 0 until array.length()) {
      val item = array.getJSONObject(index)
      val appId = item.getString("appId")
      val name = item.getString("name").trim()
      require(appId.isNotBlank() && name.isNotBlank()) { "AID service identifier and name are required" }
      apps[appId] = AidWidgetApp(appId, name, item.text("subtitle").orEmpty(), item.text("iconUrl"), item.text("darkIconUrl"))
    }
    return apps.values.toList()
  }

  // optString은 JSON null을 "null" 문자열로 돌려주므로 문자열 값만 읽는다.
  private fun JSONObject.text(key: String) = (opt(key) as? String)?.takeIf { it.isNotBlank() }
}
