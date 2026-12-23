package io.github.mohhp.essentialduas.reminders

import com.batoulapps.adhan.CalculationMethod
import com.batoulapps.adhan.CalculationParameters
import com.batoulapps.adhan.Coordinates
import com.batoulapps.adhan.Madhab
import com.batoulapps.adhan.PrayerAdjustments
import com.batoulapps.adhan.PrayerTimes
import com.batoulapps.adhan.data.DateComponents
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/**
 * Calculates the times for the native alarms. They must match the times that
 * the web app shows, so the user's method and Asr rule are passed in.
 */
object PrayerTimeCalculator {
    /** Tehran sets Maghrib when the sun is 4.5 degrees below the horizon. */
    private const val TEHRAN_MAGHRIB_ANGLE = 4.5

    /** The sun crosses this many degrees of longitude in 30 seconds. */
    private const val HALF_MINUTE_LONGITUDE = 0.125

    fun nextTriggerAt(
        prayerName: String,
        offsetMinutes: Int,
        location: PrayerLocation,
        now: Instant,
        zoneId: ZoneId,
        calcMethod: String = DEFAULT_CALC_METHOD,
        madhab: String = DEFAULT_MADHAB
    ): Instant? {
        val date = now.atZone(zoneId).toLocalDate()
        val today = prayerInstant(prayerName, location, date, calcMethod, madhab)
        if (today != null) {
            val trigger = today.minusSeconds(offsetMinutes * 60L)
            if (trigger.isAfter(now)) return trigger
        }

        val nextPrayer = prayerInstant(prayerName, location, date.plusDays(1), calcMethod, madhab)
            ?: return null
        val nextTrigger = nextPrayer.minusSeconds(offsetMinutes * 60L)
        return if (nextTrigger.isAfter(now)) nextTrigger else null
    }

    fun prayerInstant(
        prayerName: String,
        location: PrayerLocation,
        date: LocalDate,
        calcMethod: String = DEFAULT_CALC_METHOD,
        madhab: String = DEFAULT_MADHAB
    ): Instant? {
        val parameters = parametersFor(calcMethod)
        parameters.madhab = if (madhab == "Shafi") Madhab.SHAFI else Madhab.HANAFI

        val day = DateComponents(date.year, date.monthValue, date.dayOfMonth)
        // Singapore rounds every time up to the next minute, but this version of
        // the library only rounds to the nearest. Moving 30 seconds west first
        // gives the same result.
        val longitude = if (calcMethod == "Singapore") {
            location.lng - HALF_MINUTE_LONGITUDE
        } else {
            location.lng
        }
        val coordinates = Coordinates(location.lat, longitude)
        val prayerTimes = PrayerTimes(coordinates, day, parameters)

        return when (prayerName) {
            "fajr" -> prayerTimes.fajr
            "sunrise" -> prayerTimes.sunrise
            "dhuhr" -> prayerTimes.dhuhr
            "asr" -> prayerTimes.asr
            "maghrib" -> if (calcMethod == "Tehran") {
                // This version of the library has no Maghrib angle. Isha is found
                // from an angle in the same way, so it is used to find Maghrib.
                val atMaghribAngle = CalculationParameters(parameters.fajrAngle, TEHRAN_MAGHRIB_ANGLE)
                PrayerTimes(coordinates, day, atMaghribAngle).isha
            } else {
                prayerTimes.maghrib
            }
            "isha" -> prayerTimes.isha
            else -> null
        }?.toInstant()?.truncatedTo(ChronoUnit.SECONDS) // the library leaves in milliseconds from the clock
    }

    private fun parametersFor(calcMethod: String): CalculationParameters = when (calcMethod) {
        "Egyptian" -> CalculationMethod.EGYPTIAN.parameters
        "Karachi" -> CalculationMethod.KARACHI.parameters
        "UmmAlQura" -> CalculationMethod.UMM_AL_QURA.parameters
        "Dubai" -> CalculationMethod.DUBAI.parameters
        "Kuwait" -> CalculationMethod.KUWAIT.parameters
        "Qatar" -> CalculationMethod.QATAR.parameters
        "Singapore" -> CalculationMethod.SINGAPORE.parameters
        "MoonsightingCommittee" -> CalculationMethod.MOON_SIGHTING_COMMITTEE.parameters
        "NorthAmerica" -> CalculationMethod.NORTH_AMERICA.parameters
        // Not in this version of the library: values from adhan-js, which the web app uses.
        "Turkey" -> CalculationParameters(18.0, 17.0)
            .withMethodAdjustments(PrayerAdjustments(0, -7, 5, 4, 7, 0))
        "Tehran" -> CalculationParameters(17.7, 14.0)
        else -> CalculationMethod.MUSLIM_WORLD_LEAGUE.parameters
    }
}
