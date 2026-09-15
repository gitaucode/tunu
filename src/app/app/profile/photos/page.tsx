import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getCloudflareEnv } from "@/lib/cloudflare";
import { getCurrentSession } from "@/lib/session";
import PhotoManager from "../photo-manager";
import styles from "./photos-page.module.css";

export default async function ProfilePhotosPage() {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const env = await getCloudflareEnv();
  const photos = await env.DB.prepare(`
    SELECT id, visibility, is_primary, position
    FROM profile_photos
    WHERE user_id = ?
    ORDER BY position ASC, created_at ASC
  `).bind(session.user.id).all<{
    id: string;
    visibility: "public" | "after_match" | "approval_required";
    is_primary: number;
    position: number;
  }>();

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/app/profile" className={styles.back}>
          <ArrowLeft size={18} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />
          Profile
        </Link>
        <div className={styles.heading}>
          <span>YOUR PHOTOS</span>
          <div>
            <h1>Manage photos</h1>
            <b>{photos.results.length}/6</b>
          </div>
          <p>Add, replace, remove or reorder your photos. The first photo is the one people see first.</p>
        </div>
      </header>

      <section className={styles.panel} aria-label="Manage profile photos">
        <PhotoManager photos={photos.results} />
      </section>
    </main>
  );
}
