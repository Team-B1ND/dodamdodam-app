package com.b1nd.dodam.student

import android.content.Context
import android.content.Intent
import android.net.Uri

internal fun openDodam(context: Context, path: String): Intent =
  Intent(Intent.ACTION_VIEW, Uri.parse("dodamdodam://$path"), context, MainActivity::class.java)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)

internal fun openAidApp(context: Context, appId: String): Intent =
  openDodam(context, "apps/${Uri.encode(appId)}")
