"""When a backup runs, when it is late, and which old ones may go, on an invented clock."""

import unittest
from datetime import UTC, datetime, timedelta

from frostos_backup.schedule import backup_name, due, expired, late, taken_at

NOON = datetime(2026, 12, 27, 12, tzinfo=UTC)


def hours(count):
    return timedelta(hours=count)


class Schedule(unittest.TestCase):
    def test_a_backup_is_due_after_six_hours_and_when_there_is_none(self):
        self.assertTrue(due(NOON, last=None, tried=None))
        self.assertFalse(due(NOON, last=NOON - hours(5), tried=None))
        self.assertTrue(due(NOON, last=NOON - hours(6), tried=None))

    def test_a_long_sleep_makes_one_backup_due_not_one_per_missed_interval(self):
        asleep = NOON - hours(50)
        self.assertTrue(due(NOON, last=asleep, tried=asleep))
        self.assertFalse(due(NOON + timedelta(minutes=1), last=NOON, tried=NOON))

    def test_a_failure_waits_before_the_next_try(self):
        old = NOON - hours(9)
        self.assertFalse(due(NOON, last=old, tried=NOON - timedelta(minutes=5)))
        self.assertTrue(due(NOON, last=old, tried=NOON - timedelta(minutes=15)))

    def test_a_clock_set_back_does_not_stop_backups(self):
        self.assertTrue(due(NOON, last=NOON + hours(30), tried=NOON + hours(30)))

    def test_late_is_measured_from_the_data_not_the_upload(self):
        self.assertTrue(late(NOON, None))
        self.assertFalse(late(NOON, NOON - hours(7)))
        self.assertTrue(late(NOON, NOON - hours(7) - timedelta(seconds=1)))

    def test_a_copy_dated_in_the_future_says_nothing_about_now(self):
        self.assertTrue(late(NOON, NOON + hours(1)))

    def test_copies_dated_in_the_future_do_not_push_out_real_ones(self):
        old = [backup_name(NOON - timedelta(days=200 + n)) for n in range(4)]
        ahead = [backup_name(NOON + timedelta(days=1 + n)) for n in range(4)]
        self.assertEqual(expired([*old, *ahead], NOON), [])

    def test_a_name_carries_its_time_and_nothing_else_is_ours(self):
        self.assertEqual(backup_name(NOON), "frostos-20261227T120000Z.tar.age")
        self.assertEqual(taken_at("frostos-20261227T120000Z.tar.age"), NOON)
        for name in (
            "holiday.jpg",
            "frostos-20261227T120000Z.tar.age.partial",
            "frostos-x.tar.age",
        ):
            self.assertIsNone(taken_at(name))

    def test_keeps_a_week_of_all_and_a_month_of_daily_backups(self):
        names = [backup_name(NOON - hours(6 * n)) for n in range(4 * 60)]
        gone = set(expired([*names, "holiday.jpg"], NOON))
        kept = [name for name in names if name not in gone]
        self.assertNotIn("holiday.jpg", gone)
        self.assertEqual(kept[:29], names[:29])
        days = [taken_at(name).date() for name in kept[29:]]
        self.assertEqual(len(days), len(set(days)))
        self.assertLessEqual(NOON - taken_at(kept[-1]), timedelta(days=30))

    def test_the_newest_copies_stay_however_old(self):
        names = [backup_name(NOON - timedelta(days=200 + n)) for n in range(6)]
        self.assertEqual(sorted(expired(names, NOON)), sorted(names[4:]))


if __name__ == "__main__":
    unittest.main()
