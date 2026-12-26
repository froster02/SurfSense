import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { intl } from "@/i18n/intl"
import { formatDuration } from "../duration"
import { workoutLabel } from "../gym/workout-type"
import { formatDay, mondayOf } from "../india-time"
import type { HealthDay, Workout } from "../tracker-readings"
import { correctedLabel, noDataLabel, sleepText } from "./sleep-text"

/** Sleep, steps and workouts side by side per day, with no claim that one drives another. */
export function WeekTable({
  days,
  gym,
  today,
}: {
  days: HealthDay[]
  gym: Workout[] | null
  today: string
}) {
  // The source lists this week's workouts only.
  const monday = mondayOf(today)
  const workouts = (day: string) => {
    if (!gym || day < monday)
      return intl.formatMessage({
        id: "trackers_value_missing_label",
        defaultMessage: "Not available",
      })
    const done = gym.filter((workout) => workout.day === day)
    if (done.length === 0)
      return intl.formatMessage({
        id: "trackers_gym_none_label",
        defaultMessage: "None recorded",
      })
    return done
      .map(
        ({ type, minutes }) =>
          `${workoutLabel(type)} ${formatDuration(minutes)}`
      )
      .join(", ")
  }
  return (
    <Table className="text-xs @2xl:text-sm @max-2xl:[&_td]:px-1 @max-2xl:[&_th]:px-1 @max-2xl:[&_th]:whitespace-normal">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">
            {intl.formatMessage({
              id: "trackers_health_day_label",
              defaultMessage: "Day",
            })}
          </TableHead>
          <TableHead scope="col">
            {intl.formatMessage({
              id: "trackers_health_sleep_label",
              defaultMessage: "Sleep",
            })}
          </TableHead>
          <TableHead scope="col" className="text-right">
            {intl.formatMessage({
              id: "trackers_health_steps_title",
              defaultMessage: "Steps",
            })}
          </TableHead>
          <TableHead scope="col">
            {intl.formatMessage({
              id: "trackers_health_workouts_label",
              defaultMessage: "Workouts",
            })}
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {days.toReversed().map((day) => (
          <TableRow key={day.day}>
            <TableHead scope="row" className="font-normal">
              {formatDay(day.day)}
            </TableHead>
            <TableCell className="whitespace-normal tabular-nums">
              {sleepText(day)}
              {day.sleepStatus === "corrected" ? (
                <span className="text-muted-foreground">
                  {" "}
                  · {correctedLabel()}
                </span>
              ) : null}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {day.steps === null
                ? noDataLabel()
                : intl.formatNumber(day.steps)}
            </TableCell>
            <TableCell className="whitespace-normal">
              {workouts(day.day)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
