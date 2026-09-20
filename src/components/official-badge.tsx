type Props = {
  size?: number;
  className?: string;
  title?: string;
};

export default function OfficialBadge({ size = 16, className, title }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      <circle cx="12" cy="12" r="10" fill="#0083F9" />
      <path
        d="m7.6 12.2 2.75 2.75 6.05-6.1"
        fill="none"
        stroke="#fff"
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
