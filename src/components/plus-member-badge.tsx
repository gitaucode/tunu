import { BadgeCheck } from "lucide-react";

type Props = {
  size?: number;
  className?: string;
  title?: string;
};

export default function PlusMemberBadge({ size = 18, className, title = "TUNU+ member" }: Props) {
  return (
    <BadgeCheck
      size={size}
      strokeWidth={2.2}
      className={className}
      color="var(--violet)"
      fill="var(--lilac)"
      role="img"
      aria-label={title}
    />
  );
}
