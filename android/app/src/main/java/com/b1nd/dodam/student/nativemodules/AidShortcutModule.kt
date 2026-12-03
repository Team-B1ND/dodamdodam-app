package com.b1nd.dodam.student.nativemodules

import android.content.pm.ShortcutInfo
import android.content.pm.ShortcutManager
import android.graphics.drawable.Icon
import android.os.Build
import com.b1nd.dodam.student.R
import com.b1nd.dodam.student.openAidApp
import com.b1nd.dodam.student.widget.AidWidgetIcons
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

class AidShortcutModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

  override fun getName() = "AidShortcut"

  @ReactMethod
  fun requestPin(appId: String, name: String, iconUrl: String, promise: Promise) {
    scope.launch {
      try {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
          promise.resolve(false)
          return@launch
        }

        val context = reactApplicationContext
        val manager = context.getSystemService(ShortcutManager::class.java)
        if (manager?.isRequestPinShortcutSupported != true) {
          promise.resolve(false)
          return@launch
        }

        val icon = AidWidgetIcons.load(context, iconUrl)?.let(Icon::createWithBitmap)
          ?: Icon.createWithResource(context, R.mipmap.ic_launcher)
        val shortcut = ShortcutInfo.Builder(context, "aid:${appId.lowercase()}")
          .setShortLabel(name)
          .setIcon(icon)
          .setIntent(openAidApp(context, appId))
          .build()
        promise.resolve(manager.requestPinShortcut(shortcut, null))
      } catch (error: CancellationException) {
        throw error
      } catch (error: Exception) {
        promise.reject("AID_SHORTCUT_REQUEST_FAILED", error)
      }
    }
  }

  override fun invalidate() {
    scope.cancel()
    super.invalidate()
  }
}
