package io.github.mohhp.essentialduas.reminders

import com.google.gson.Gson
import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.abs
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ReminderTimesTest {
    private val london = PrayerLocation(51.5072, -0.1276)
    private val zone = ZoneId.of("Europe/London")

    /** TC-N01: every method and Asr rule gives the times that the web app shows. */
    @Test
    fun nativeTimesMatchTheWebApp() {
        val rows = fixture().readLines().drop(1).filter { it.isNotBlank() }.map { it.split(",") }
        assertEquals(CALC_METHODS, rows.map { it[0] }.toSet())

        var compared = 0
        rows.forEach { row ->
            val location = PrayerLocation(row[3].toDouble(), row[4].toDouble())
            REMINDER_PRAYER_ORDER.forEachIndexed { index, prayer ->
                val native = PrayerTimeCalculator
                    .prayerInstant(prayer, location, LocalDate.parse(row[5]), row[0], row[1])!!
                val difference = abs(native.epochSecond - row[6 + index].toLong())
                // One second allows for the two libraries rounding half seconds differently.
                assertTrue("$prayer, ${row.take(6)}: $difference seconds apart", difference <= 1)
                compared += 1
            }
        }
        assertEquals(12 * 2 * 6 * 12 * 6, compared)
    }

    /** TC-N02: the next alarm uses the chosen method, the chosen Asr rule and the offset. */
    @Test
    fun nextAlarmFollowsTheChoice() {
        val now = Instant.parse("2026-12-23T00:30:00Z")
        fun next(prayer: String, offset: Int, method: String, madhab: String) =
            PrayerTimeCalculator.nextTriggerAt(prayer, offset, london, now, zone, method, madhab)!!

        assertNotEquals(next("isha", 0, "MuslimWorldLeague", "Hanafi"), next("isha", 0, "Karachi", "Hanafi"))
        assertNotEquals(next("asr", 0, "Karachi", "Hanafi"), next("asr", 0, "Karachi", "Shafi"))
        assertEquals(next("asr", 0, "Karachi", "Shafi").minusSeconds(600), next("asr", 10, "Karachi", "Shafi"))
    }

    /** TC-N03: settings saved by an older version, or damaged ones, fall back to the default choice. */
    @Test
    fun missingOrUnknownChoiceFallsBack() {
        fun load(json: String) =
            normalizeReminderSettings(Gson().fromJson(json, ReminderSettings::class.java))

        listOf(
            """{"enabled":true,"offsetMinutes":10}""",
            """{"enabled":true,"offsetMinutes":10,"calcMethod":"Unknown","madhab":"x"}""",
            """{"enabled":true,"offsetMinutes":10,"calcMethod":null,"madhab":null}"""
        ).forEach { json ->
            val settings = load(json)
            assertTrue(settings.enabled)
            assertEquals(10, settings.offsetMinutes)
            assertEquals(DEFAULT_CALC_METHOD, settings.calcMethod)
            assertEquals(DEFAULT_MADHAB, settings.madhab)
        }
        val kept = load("""{"calcMethod":"Karachi","madhab":"Shafi"}""")
        assertEquals("Karachi" to "Shafi", kept.calcMethod to kept.madhab)
    }

    private fun fixture(): File {
        val name = "tests/fixtures/native-parity/web-times.csv"
        return generateSequence(File("").absoluteFile) { it.parentFile }
            .map { File(it, name) }
            .first { it.exists() }
    }
}
