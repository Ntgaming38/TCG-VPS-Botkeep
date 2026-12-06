import { Monitor, MonitorSmartphone, Smartphone } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { parseDeviceLayout, type DeviceLayout } from "@/lib/deviceLayout";

const layouts = {
  auto: { label: "Tự động", icon: MonitorSmartphone },
  phone: { label: "Điện thoại", icon: Smartphone },
  desktop: { label: "Máy tính", icon: Monitor },
};

export function DeviceLayoutMenu({ value, onChange }: {
  value: DeviceLayout;
  onChange: (value: DeviceLayout) => void;
}) {
  const CurrentIcon = layouts[value].icon;
  const label = `Đổi bố cục · ${layouts[value].label}`;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sidebar-accent/15 shadow-sm transition-colors hover:bg-sidebar-accent/25 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CurrentIcon className="size-5" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className="w-44 rounded-xl">
        <DropdownMenuLabel>Bố cục điều hướng</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={next => onChange(parseDeviceLayout(next))}>
          {Object.entries(layouts).map(([mode, { label, icon: Icon }]) => (
            <DropdownMenuRadioItem key={mode} value={mode} className="min-h-9">
              <Icon aria-hidden="true" />
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
