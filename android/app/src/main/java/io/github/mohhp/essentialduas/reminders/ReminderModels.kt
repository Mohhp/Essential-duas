package io.github.mohhp.essentialduas.reminders

data class PrayerLocation(
    val lat: Double,
    val lng: Double,
    val city: String? = null,
    val cityKey: String? = null,
    val country: String? = null
)

data class ReminderSettings(
    val enabled: Boolean = false,
    val mode: String = "tone",
    val soundId: String = "ding",
    val playAdhanSound: Boolean = true,
    val sameSoundForAll: Boolean = true,
    val prayerSounds: Map<String, String> = DEFAULT_PRAYER_SOUNDS,
    val offsetMinutes: Int = 0,
    val prayers: Map<String, Boolean> = DEFAULT_ENABLED_PRAYERS,
    val calcMethod: String = DEFAULT_CALC_METHOD,
    val madhab: String = DEFAULT_MADHAB
)

data class NativeReminderState(
    val settings: ReminderSettings = ReminderSettings(),
    val location: PrayerLocation? = null,
    val nextReminder: ScheduledReminder? = null,
    val lastSyncReason: String? = null,
    val lastSyncedAt: Long? = null
)

data class ScheduledReminder(
    val prayerName: String,
    val triggerAt: Long,
    val offsetMinutes: Int
)

// The names match the options on the Prayer screen of the web app (index.html).
const val DEFAULT_CALC_METHOD = "MuslimWorldLeague"
const val DEFAULT_MADHAB = "Hanafi"

val CALC_METHODS = setOf(
    "MuslimWorldLeague", "Egyptian", "Karachi", "UmmAlQura", "Dubai",
    "Kuwait", "Qatar", "Singapore", "Turkey", "Tehran",
    "MoonsightingCommittee", "NorthAmerica"
)

val MADHABS = setOf("Hanafi", "Shafi")

val REMINDER_PRAYER_ORDER = listOf("fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha")

val DEFAULT_ENABLED_PRAYERS = linkedMapOf(
    "fajr" to true,
    "sunrise" to true,
    "dhuhr" to true,
    "asr" to true,
    "maghrib" to true,
    "isha" to true
)

val DEFAULT_PRAYER_SOUNDS = linkedMapOf(
    "fajr" to "bell",
    "sunrise" to "ding",
    "dhuhr" to "ding",
    "asr" to "ding",
    "maghrib" to "bell",
    "isha" to "nasheed"
)

/** Replaces anything missing or unknown, so that settings saved by an older version still work. */
internal fun normalizeReminderSettings(settings: ReminderSettings): ReminderSettings {
    val clampedOffset = settings.offsetMinutes.coerceIn(0, 15).let {
        when (it) {
            0, 5, 10, 15 -> it
            in 1..4 -> 0
            in 6..9 -> 5
            in 11..14 -> 10
            else -> 15
        }
    }
    return settings.copy(
        mode = settings.mode.takeIf { it in setOf("adhan", "tone", "silent") } ?: "tone",
        soundId = settings.soundId.ifBlank { "ding" },
        playAdhanSound = settings.playAdhanSound,
        offsetMinutes = clampedOffset,
        calcMethod = settings.calcMethod.takeIf { it in CALC_METHODS } ?: DEFAULT_CALC_METHOD,
        madhab = settings.madhab.takeIf { it in MADHABS } ?: DEFAULT_MADHAB,
        prayerSounds = DEFAULT_PRAYER_SOUNDS + settings.prayerSounds.filterKeys { it in REMINDER_PRAYER_ORDER },
        prayers = DEFAULT_ENABLED_PRAYERS + settings.prayers.filterKeys { it in REMINDER_PRAYER_ORDER }
    )
}
