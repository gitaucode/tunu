import Link from "next/link";
import { ArrowRight, Crown } from "lucide-react";
import styles from "./plus-nudge.module.css";

type PlusNudgeProps = {
  title: string;
  description: string;
  cta?: string;
  variant?: "strip" | "card" | "gate";
  active?: boolean;
};

export default function PlusNudge({
  title,
  description,
  cta = "Explore TUNU+",
  variant = "card",
  active = false,
}: PlusNudgeProps) {
  return (
    <aside className={`${styles.nudge} ${styles[variant]} ${active ? styles.active : ""}`}>
      <span className={styles.icon} aria-hidden="true"><Crown size={20} strokeWidth={1.9} /></span>
      <div className={styles.copy}>
        <span className={styles.eyebrow}>{active ? "TUNU+ ACTIVE" : "TUNU+"}</span>
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      <Link href="/app/plus" prefetch className={styles.action}>
        <span>{cta}</span><ArrowRight size={15} strokeWidth={2} aria-hidden="true" />
      </Link>
    </aside>
  );
}
