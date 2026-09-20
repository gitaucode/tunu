type Props = {
  size?: number;
  className?: string;
  title?: string;
};

export default function PlusMemberBadge({ size = 18, className, title = "TUNU+ member" }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label={title}
      focusable="false"
    >
      <path
        d="M12 2.6 20.2 8.2 17.1 19.2 12 22 6.9 19.2 3.8 8.2 12 2.6Z"
        fill="var(--violet-deep)"
      />
      <path
        d="M7.2 8.4 12 5.2l4.8 3.2-1.15 1.45H8.35L7.2 8.4Z"
        fill="rgba(255,255,255,.22)"
      />
      <path
        d="M12 8.9v6.2M8.9 12h6.2"
        stroke="#fff"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
