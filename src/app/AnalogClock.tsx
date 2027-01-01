import { elapsedClock } from "@/lib/time";

const TICKS = Array.from({ length: 12 }, (_, index) => index);

export default function AnalogClock({
  elapsedMs,
  color,
}: {
  elapsedMs: number;
  color: string;
}) {
  const clock = elapsedClock(elapsedMs);
  return (
    <div className="clock" style={{ color }} aria-label={clock.label}>
      <svg className="analog" viewBox="0 0 100 100" role="img" aria-hidden="true">
        <circle className="analog-face" cx="50" cy="50" r="46" />
        {TICKS.map((tick) => {
          const angle = (tick * 30 * Math.PI) / 180;
          const outer = 42;
          const inner = tick % 3 === 0 ? 34 : 37;
          return (
            <line
              key={tick}
              className={tick % 3 === 0 ? "analog-tick major" : "analog-tick"}
              x1={50 + Math.sin(angle) * inner}
              y1={50 - Math.cos(angle) * inner}
              x2={50 + Math.sin(angle) * outer}
              y2={50 - Math.cos(angle) * outer}
            />
          );
        })}
        <line
          className="analog-hand hour"
          x1="50"
          y1="50"
          x2="50"
          y2="28"
          transform={`rotate(${clock.hourAngle} 50 50)`}
        />
        <line
          className="analog-hand minute"
          x1="50"
          y1="54"
          x2="50"
          y2="18"
          transform={`rotate(${clock.minuteAngle} 50 50)`}
        />
        <circle className="analog-pin" cx="50" cy="50" r="3.2" />
      </svg>
      <div className="clock-readout">
        <div className="clock-days">{clock.daysText}</div>
        <div className="clock-time">{clock.timeText}</div>
      </div>
    </div>
  );
}
