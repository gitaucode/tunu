type DirectionalIconProps = {
  className?: string;
  size?: number;
};

function iconProps(size: number, className?: string) {
  return {
    className,
    width: size,
    height: size,
    viewBox: "0 0 16 16",
    fill: "none",
    style: { flex: "0 0 auto", verticalAlign: "-0.12em" },
    "aria-hidden": true as const,
    focusable: false as const,
  };
}

export function ArrowUpRightIcon({ className, size = 14 }: DirectionalIconProps) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M4.75 11.25 11.25 4.75M6 4.75h5.25V10" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowLeftIcon({ className, size = 14 }: DirectionalIconProps) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M13 8H3.75M7.25 4.5 3.75 8l3.5 3.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowDownIcon({ className, size = 14 }: DirectionalIconProps) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="M8 3.25v9.5M4.5 9.25 8 12.75l3.5-3.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChevronLeftIcon({ className, size = 16 }: DirectionalIconProps) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="m10 3.75-4.25 4.25L10 12.25" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChevronRightIcon({ className, size = 16 }: DirectionalIconProps) {
  return (
    <svg {...iconProps(size, className)}>
      <path d="m6 3.75 4.25 4.25L6 12.25" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
