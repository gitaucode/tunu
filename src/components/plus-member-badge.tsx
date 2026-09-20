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
      <path d="M12 2.4 20.7 8.7 17.4 20.3 12 22 6.6 20.3 3.3 8.7 12 2.4Z" fill="var(--violet-deep)" />
      <path d="M3.3 8.7h17.4L12 22 3.3 8.7Z" fill="rgba(255,255,255,.08)" />
      <path d="M12 2.4 8.5 8.7 12 22l3.5-13.3L12 2.4Z" fill="rgba(255,255,255,.12)" />
      <path d="M12 9.1v5.8M9.1 12h5.8" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
