/** Picks a time format that suits the span: seconds for live bursts, weekdays for multi-day runs. */
export function timeFormatter(times: number[]): (time: number) => string {
  const span = times.length > 1 ? Math.abs(times[times.length - 1] - times[0]) : 0;
  const options: Intl.DateTimeFormatOptions =
    span > 18 * 3_600_000
      ? { weekday: 'short', hour: '2-digit', minute: '2-digit' }
      : span > 20 * 60_000
        ? { hour: '2-digit', minute: '2-digit' }
        : { hour: '2-digit', minute: '2-digit', second: '2-digit' };
  const formatter = new Intl.DateTimeFormat(undefined, { ...options, hour12: false });
  return (time) => formatter.format(time);
}
