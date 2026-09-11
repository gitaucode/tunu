import styles from "./discover.module.css";

const demoProfile = {
  name: "Maya",
  age: 29,
  location: "Mombasa",
  distance: "4 km away",
  bio: "Designer, reader, and permanently convinced there is room for one more coffee.",
  interests: ["Books", "Coffee", "Photography", "Beach walks"],
};

export default function DiscoverPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>DISCOVER</span>
          <h1>Someone worth noticing.</h1>
        </div>
        <button className={styles.filter}>Preferences</button>
      </header>

      <section className={styles.stage}>
        <article className={styles.card}>
          <div className={styles.photo}>
            <div className={styles.placeholder}>M</div>
            <div className={styles.photoCount}>1 / 4</div>
          </div>
          <div className={styles.content}>
            <div className={styles.identity}>
              <div>
                <h2>{demoProfile.name}, {demoProfile.age}</h2>
                <p>{demoProfile.location} · {demoProfile.distance}</p>
              </div>
              <span className={styles.verified}>✓</span>
            </div>
            <p className={styles.bio}>{demoProfile.bio}</p>
            <div className={styles.tags}>{demoProfile.interests.map((item) => <span key={item}>{item}</span>)}</div>
            <div className={styles.prompt}>
              <small>MY PERFECT SUNDAY</small>
              <strong>Slow breakfast, a bookshop, then somewhere near the water.</strong>
            </div>
          </div>
        </article>

        <div className={styles.actions}>
          <button aria-label="Pass" className={styles.pass}>×</button>
          <button aria-label="Like" className={styles.like}>♥</button>
        </div>

        <aside className={styles.privateDemo}>
          <span className={styles.lock}>🔒</span>
          <div><strong>Private Photo Mode</strong><p>Profiles can stay blurred until a match or individual approval.</p></div>
        </aside>
      </section>
    </main>
  );
}
