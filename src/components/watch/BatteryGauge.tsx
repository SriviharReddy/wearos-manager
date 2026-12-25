import React from "react";
import { Zap, Thermometer } from "lucide-react";
import { clsx } from "clsx";

interface BatteryGaugeProps {
  level: number;
  status: string;
  temperature: number;
  isCharging?: boolean;
  size?: number;
}

export const BatteryGauge: React.FC<BatteryGaugeProps> = ({
  level,
  status,
  temperature,
  isCharging = false,
  size = 156,
}) => {
  const clamped = Math.min(100, Math.max(0, level));
  const strokeWidth = 7;
  const center = size / 2;
  const radius = center - 16;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped > 50 ? "#34d399" : clamped > 20 ? "#f59e0b" : "#f43f5e";

  // Subtle watch-bezel tick marks
  const ticks = Array.from({ length: 24 }, (_, i) => {
    const angle = (i * 360) / 24;
    const isMajor = i % 6 === 0;
    const outerR = center - 3;
    const innerR = isMajor ? center - 9 : center - 6.5;
    const rad = ((angle - 90) * Math.PI) / 180;
    return {
      x1: center + innerR * Math.cos(rad),
      y1: center + innerR * Math.sin(rad),
      x2: center + outerR * Math.cos(rad),
      y2: center + outerR * Math.sin(rad),
      isMajor,
    };
  });

  return (
    <div className="flex flex-col items-center justify-center">
      <div
        className="relative flex items-center justify-center rounded-full"
        style={{ width: size, height: size }}
      >
        <svg className="w-full h-full" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
          {/* Outer bezel ring */}
          <circle
            cx={center}
            cy={center}
            r={center - 1}
            fill="#0d0d10"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />

          {/* Tick marks */}
          {ticks.map((tk, idx) => (
            <line
              key={idx}
              x1={tk.x1}
              y1={tk.y1}
              x2={tk.x2}
              y2={tk.y2}
              stroke={tk.isMajor ? "rgba(255,255,255,0.32)" : "rgba(255,255,255,0.12)"}
              strokeWidth={tk.isMajor ? 1.5 : 1}
              strokeLinecap="round"
            />
          ))}

          {/* Track arc */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke="rgba(255,255,255,0.07)"
            strokeWidth={strokeWidth}
            fill="transparent"
          />

          {/* Battery arc */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            transform={`rotate(-90 ${center} ${center})`}
            className="transition-all duration-700 ease-out"
          />

          {/* Subtle inner hairline */}
          <circle
            cx={center}
            cy={center}
            r={radius - 10}
            fill="transparent"
            stroke="rgba(255,255,255,0.045)"
            strokeWidth="1"
          />
        </svg>

        {/* Dial readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center select-none">
          <div className="flex items-center gap-0.5">
            {isCharging && <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
            <span className="text-[28px] leading-none font-semibold font-mono tracking-tight text-zinc-50 tabular-nums">
              {clamped}
              <span className="text-sm text-zinc-500 font-medium">%</span>
            </span>
          </div>
          <span className="text-[9.5px] font-semibold text-zinc-500 uppercase tracking-[0.14em] mt-1.5">
            {status}
          </span>
        </div>
      </div>

      {/* Temperature readout */}
      <div className="flex items-center gap-1.5 mt-3 px-2.5 py-1 rounded-full bg-canvas/80 border border-line text-[11px] font-mono text-zinc-300 tabular-nums">
        <Thermometer
          className={clsx("w-3 h-3", temperature > 38 ? "text-rose-400" : "text-zinc-500")}
        />
        <span>{temperature.toFixed(1)} °C</span>
      </div>
    </div>
  );
};
