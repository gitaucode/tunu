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
      color="#7a4d8f"
      fill="#f0e4f5"
      role="img"
      aria-label={title}
    />
  );
}
