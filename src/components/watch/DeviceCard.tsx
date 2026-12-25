import React from "react";
import { DeviceInfo } from "@/types/adb";
import { Badge } from "@/components/common/Badge";
import { useTranslation } from "react-i18next";

interface DeviceCardProps {
  info: DeviceInfo;
}

export const DeviceCard: React.FC<DeviceCardProps> = ({ info }) => {
  const { t } = useTranslation();

  const specs = [
    {
      label: t("dashboard.osVersion"),
      value: `Android ${info.android_version}`,
      sub: `API ${info.sdk_level}`,
    },
    {
      label: t("dashboard.wearVersion"),
      value: info.wearos_version || "Unknown",
      sub: "Platform",
    },
    {
      label: t("dashboard.screen"),
      value: info.resolution,
      sub: `${info.density} DPI`,
    },
    {
      label: t("dashboard.ipAddress"),
      value: info.ip_address || "Unavailable",
      sub: "Local network",
      mono: true,
    },
    {
      label: t("dashboard.serial"),
      value: info.serial,
      sub: "ADB transport",
      mono: true,
    },
    {
      label: t("dashboard.build"),
      value: info.build_number,
      sub: "Firmware",
      mono: true,
    },
  ];

  return (
    <div className="flex flex-col justify-between h-full">
      {/* Device identity header */}
      <div className="flex items-start justify-between gap-4 pb-5 border-b border-line-subtle">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl font-semibold text-zinc-50 tracking-tight truncate">
              {info.manufacturer} {info.model}
            </h2>
            <Badge variant="success" dot>
              Connected
            </Badge>
          </div>
          <p className="text-xs text-zinc-500 mt-1 font-mono truncate select-text">
            {info.serial}
          </p>
        </div>
      </div>

      {/* Clean hairline spec ledger (zero nested card boxes) */}
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-5 pt-5">
        {specs.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="section-kicker">{item.label}</dt>
            <dd
              className={`mt-1 text-[13px] font-medium text-zinc-100 truncate select-text tabular-nums ${
                item.mono ? "font-mono text-[12px]" : ""
              }`}
              title={item.value}
            >
              {item.value}
            </dd>
            <div className="text-[11px] text-zinc-500 mt-0.5 truncate">{item.sub}</div>
          </div>
        ))}
      </dl>
    </div>
  );
};
