package expo.modules.walktracker

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.net.Uri
import android.os.Bundle
import android.util.Log
import org.json.JSONObject

/**
 * What TrainDex can ask: which Pokémon there are, and to give one the EXP of a workout. Nobody else gets an answer,
 * and nothing leaves the phone. It works with the app closed, from the files [WalkStore] keeps.
 */
class PokemonProvider : ContentProvider() {
  override fun onCreate() = true

  override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
    if (callingPackage != TRAINDEX) throw SecurityException("Only for TrainDex")
    val context = context ?: return Bundle.EMPTY
    val store = WalkStore.of(context)
    return try {
      when (method) {
        "roster" -> Bundle().apply { putString("json", store.roster()) }
        "give" -> Bundle().apply { putBoolean("ok", store.give(JSONObject(arg.orEmpty()))) }
        else -> Bundle.EMPTY
      }
    } catch (error: org.json.JSONException) {
      Log.w("Stepdex", "provider", error)
      Bundle.EMPTY
    }
  }

  // It is only for `call`.
  override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?) = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?) = 0

  private companion object {
    const val TRAINDEX = "com.trainme.app"
  }
}
