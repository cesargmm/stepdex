package expo.modules.walktracker

import android.content.Context
import android.content.pm.PackageManager
import android.health.connect.AggregateRecordsRequest
import android.health.connect.AggregateRecordsResponse
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.ReadRecordsResponse
import android.health.connect.TimeInstantRangeFilter
import android.health.connect.datatypes.StepsRecord
import android.os.Build
import android.os.OutcomeReceiver
import android.os.SystemClock
import androidx.annotation.RequiresApi
import java.time.Instant

/**
 * The phone's own count, from Health Connect, for the stretches of today the app was not counting:
 * before it was installed or while it was paused. The rest comes from the sensor, which is immediate
 * and works with the app closed; reading both for the same minutes would count them twice.
 */
object PhoneSteps {
  private const val PERMISSION = "android.permission.health.READ_STEPS"
  /** Other apps write their steps late, so it asks again, but not at every call. */
  private const val WAIT_MS = 60_000L
  /** More than a day of minute-long records. */
  private const val MAX_RECORDS = 5_000
  /** The last one for each stretch and origin, to log only what changes. */
  private val answers = mutableMapOf<Pair<Long, String>, Long>()
  private var askedAt = -WAIT_MS

  fun read(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return
    if (context.checkSelfPermission(PERMISSION) != PackageManager.PERMISSION_GRANTED) return
    val store = WalkStore.of(context)
    val gaps = store.gaps()
    if (gaps.isEmpty() || SystemClock.elapsedRealtime() - askedAt < WAIT_MS) return
    askedAt = SystemClock.elapsedRealtime()
    for ((from, to) in gaps) if (to > from) ask(context, store, from, to)
  }

  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun ask(context: Context, store: WalkStore, from: Long, to: Long) {
    val health = context.getSystemService(HealthConnectManager::class.java) ?: return
    val range = TimeInstantRangeFilter.Builder().setStartTime(Instant.ofEpochMilli(from)).setEndTime(Instant.ofEpochMilli(to)).build()
    fun add(origin: String, steps: Long) {
      store.addMissed(from, steps)
      WalkService.refresh(context)
      if (answers.put(from to origin, steps) != steps) store.record("health", "$origin: $steps")
    }
    fun <T> answer(use: (T) -> Unit) = object : OutcomeReceiver<T, HealthConnectException> {
      override fun onResult(result: T) = use(result)
      override fun onError(error: HealthConnectException) = store.record("error", "health connect: ${error.message}")
    }
    try {
      // Its own total joins every source without repeating steps, but leaves out the apps that are
      // not in the user's list of priorities, which may be all of them.
      val total = AggregateRecordsRequest.Builder<Long>(range).addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build()
      health.aggregate(total, context.mainExecutor, answer<AggregateRecordsResponse<Long>> { add("total", it.get(StepsRecord.STEPS_COUNT_TOTAL) ?: 0) })
      // So each source is added up too, and the one with most steps counts if it is ahead.
      val records = ReadRecordsRequestUsingFilters.Builder(StepsRecord::class.java).setTimeRangeFilter(range).setPageSize(MAX_RECORDS).build()
      health.readRecords(
        records,
        context.mainExecutor,
        answer<ReadRecordsResponse<StepsRecord>> { response ->
          val bySource = response.records.groupBy { it.metadata.dataOrigin.packageName }.mapValues { (_, list) -> list.sumOf { it.within(from, to) } }
          add("best of ${bySource.size}", bySource.values.maxOrNull() ?: 0)
        },
      )
    } catch (error: RuntimeException) {
      store.record("error", "health connect: ${error.message}")
    }
  }

  /** The steps of a record that fall in a stretch, as if they were taken evenly. */
  @RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
  private fun StepsRecord.within(from: Long, to: Long): Long {
    val (start, end) = startTime.toEpochMilli() to endTime.toEpochMilli()
    if (end <= start) return count
    return count * (minOf(end, to) - maxOf(start, from)).coerceAtLeast(0) / (end - start)
  }
}
