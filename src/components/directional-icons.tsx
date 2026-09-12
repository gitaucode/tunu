import {
  ArrowDown,
  ArrowLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

type DirectionalIconProps = {
  className?: string;
  size?: number;
};

const shared = {
  strokeWidth: 1.8,
  absoluteStrokeWidth: true,
  "aria-hidden": true as const,
};

export function ArrowUpRightIcon({ className, size = 16 }: DirectionalIconProps) {
  return <ArrowUpRight className={className} size={size} {...shared} />;
}

export function ArrowLeftIcon({ className, size = 16 }: DirectionalIconProps) {
  return <ArrowLeft className={className} size={size} {...shared} />;
}

export function ArrowDownIcon({ className, size = 16 }: DirectionalIconProps) {
  return <ArrowDown className={className} size={size} {...shared} />;
}

export function ChevronLeftIcon({ className, size = 17 }: DirectionalIconProps) {
  return <ChevronLeft className={className} size={size} {...shared} />;
}

export function ChevronRightIcon({ className, size = 17 }: DirectionalIconProps) {
  return <ChevronRight className={className} size={size} {...shared} />;
}
