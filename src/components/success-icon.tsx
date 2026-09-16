type SuccessIconProps = {
  className?: string;
  title?: string;
};

export default function SuccessIcon({ className, title }: SuccessIconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 50 50"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <circle fill="#25AE88" cx="25" cy="25" r="25" />
      <polyline
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeMiterlimit="10"
        points="38,15 22,33 12,25"
      />
    </svg>
  );
}
