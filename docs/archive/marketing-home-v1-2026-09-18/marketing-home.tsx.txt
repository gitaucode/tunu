"use client";
import { useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { ArrowDownIcon, ArrowLeftIcon, ArrowUpRightIcon } from "@/components/directional-icons";
import "./marketing.css";
const content: Record<string, [string, string]> = {
  privacy: ['Your privacy matters.', 'TUNU stores account and profile information, photos and messages to provide the dating service. You can control profile visibility and photo access. Fonts load from Google Fonts and homepage photos load from Pexels. A full privacy policy is still being prepared for launch.'],
  terms: ['A thoughtful beginning.', 'TUNU is intended for adults aged 18 and over. TUNU is in development. Full service terms are still being prepared for public launch.'],
  guidelines: ['Room for you. Respect for everyone.', 'Our starting point is simple: be honest about who you are, respect other people’s boundaries, and treat every connection with care. Harassment, hate, impersonation, and pressure have no place here. Full community guidelines will be available at launch.'],
  support: ['We’re still getting ready.', 'Member support will be available when TUNU launches. For now, explore the Safety section to see the safeguards we’re building into the experience.']
};

export default function MarketingHome() {
const [menuOpen,setMenuOpen]=useState(false);
const [info,setInfo]=useState<[string,string]>(["", ""]);
const dialog=useRef<HTMLDialogElement>(null);
function openInfo(key:string){setInfo(content[key]);dialog.current?.showModal();}
function requestInstall(){window.dispatchEvent(new Event("tunu:request-install"));}
return <div className="marketing">
<header className="header shell">
  <a className="wordmark" href="#" aria-label="TUNU home">
    <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" style={{ display: "block", width: 132, height: "auto" }} />
  </a>
  <nav id="marketing-nav" className={menuOpen ? "open" : ""} aria-label="Main navigation" onClick={() => setMenuOpen(false)}>
    <a href="#why-tunu">Why TUNU</a>
    <a href="#how-it-works">How it works</a>
    <a href="#safety">Safety</a>
  </nav>
  <div className="header-actions">
    <button type="button" className="pill-button small" onClick={requestInstall}>Install TUNU <ArrowUpRightIcon size={14} /></button>
  </div>
  <button className="menu-button" aria-label={menuOpen ? "Close navigation" : "Open navigation"} aria-expanded={menuOpen} aria-controls="marketing-nav" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={21} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" /> : <Menu size={21} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" />}</button>
</header>

<main>
  <section className="hero shell">
    <div className="hero-copy">
      <div className="kicker"><span>✳</span> LESBIAN DATING, WITHOUT THE GUESSWORK</div>
      <h1>Meet women.<br /><span>Feel the spark.</span></h1>
      <p className="hero-lede">TUNU is a dating space made for women who love women. Discover people you actually want to know, start conversations without the awkwardness, and let something real begin.</p>
      <div className="hero-actions">
        <button type="button" className="pill-button" onClick={requestInstall}>Install TUNU <ArrowUpRightIcon size={15} /></button>
        <a href="#how-it-works" className="text-link">See how it works <ArrowDownIcon size={13} /></a>
      </div>
      <div className="hero-points" aria-label="TUNU benefits">
        <span>18+ only</span><span>Built for lesbian dating</span><span>Your pace, your boundaries</span>
      </div>
    </div>

    <div className="hero-visual" aria-label="Women connecting on TUNU">
      <div className="hero-blob blob-one"></div>
      <div className="hero-blob blob-two"></div>
      <figure className="hero-main-photo">
        <img src="/marketing/tunu-hero-forehead-kiss-v3.webp" alt="Two Black women sharing a tender forehead kiss" fetchPriority="high" />
        <figcaption>real connection, minus the performance</figcaption>
      </figure>
      <div className="match-card card-one">
        <span className="match-label">Your kind of date</span>
        <strong>Coffee + a long walk?</strong>
        <span>Absolutely.</span>
      </div>
      <div className="match-card card-two">
        <span className="heart">♥</span>
        <strong>A little chemistry</strong>
        <span>can go a long way.</span>
      </div>
    </div>
  </section>

  <section className="positioning">
    <div className="shell positioning-inner">
      <p className="section-kicker">MADE FOR THIS FROM DAY ONE</p>
      <h2>Not a dating app with a lesbian filter.<br /><span>A lesbian dating app, full stop.</span></h2>
      <p>TUNU is being built around how women who love women actually want to meet: with less noise, more intention, better boundaries and enough fun to keep dating feeling like dating.</p>
    </div>
  </section>

  <section className="easy shell" id="why-tunu">
    <div className="easy-gallery">
      <figure className="easy-photo tall">
        <img src="https://images.pexels.com/photos/7446578/pexels-photo-7446578.jpeg?auto=compress&cs=tinysrgb&w=1200" alt="Two Black women laughing together" />
      </figure>
      <figure className="easy-photo small-photo">
        <img src="/marketing/tunu-easy-coffee-date-v2.webp" alt="Two women smiling at each other over coffee" />
      </figure>
      <span className="gallery-sticker">easy to start.<br />fun to keep going.</span>
    </div>
    <div className="easy-copy">
      <p className="section-kicker">DATING SHOULD FEEL GOOD</p>
      <h2>Less swiping fatigue.<br />More <span>“wait, she’s cute.”</span></h2>
      <p>TUNU keeps the experience clear and human. Show up as yourself, discover women who catch your attention, and move from match to conversation without turning dating into a second job.</p>
      <div className="benefit-list">
        <div><b>01</b><span><strong>Profiles with personality</strong>Say more than a photo ever could.</span></div>
        <div><b>02</b><span><strong>Easy discovery</strong>Find women you genuinely want to know.</span></div>
        <div><b>03</b><span><strong>Conversations that start naturally</strong>Shared interests make the first hello easier.</span></div>
      </div>
      <button type="button" className="pill-button light" onClick={requestInstall}>Install TUNU <ArrowUpRightIcon size={15} /></button>
    </div>
  </section>

  <section className="how" id="how-it-works">
    <div className="shell">
      <div className="section-heading">
        <div>
          <p className="section-kicker">FROM PROFILE TO FIRST DATE</p>
          <h2>Three steps.<br /><span>Zero mystery.</span></h2>
        </div>
        <div className="section-heading-aside">
          <p>TUNU is designed to make lesbian dating feel simple from the moment you arrive.</p>
          <figure className="how-illustration">
            <span className="how-art-spark">✦</span>
            <img src="/marketing/tunu-spark.svg" alt="Playful TUNU illustration of two women meeting around a heart and conversation spark" />
            <figcaption>say hi. see what happens.</figcaption>
          </figure>
        </div>
      </div>
      <div className="step-grid">
        <article className="step-card peach">
          <span className="step-number">01</span>
          <div className="step-visual"><img src="/marketing/step-profile.webp" alt="Illustrated TUNU profile card for an adult woman with interests and a dating prompt" loading="lazy" /></div>
          <h3>Be unmistakably you.</h3>
          <p>Add the details that make it easier for the right woman to notice you.</p>
        </article>
        <article className="step-card lilac">
          <span className="step-number">02</span>
          <div className="step-visual"><img src="/marketing/step-match.webp" alt="Illustration of two adult women connecting over shared interests" loading="lazy" /></div>
          <h3>Find your kind of person.</h3>
          <p>Explore profiles, notice the little things, and follow the feeling when someone stands out.</p>
        </article>
        <article className="step-card butter">
          <span className="step-number">03</span>
          <div className="step-visual"><img src="/marketing/step-chat.webp" alt="Illustration of two adult women starting a conversation on TUNU" loading="lazy" /></div>
          <h3>Say hello.</h3>
          <p>No perfect opener required. A good conversation only needs somewhere to start.</p>
        </article>
      </div>
    </div>
  </section>

  <section className="community shell">
    <div className="community-copy">
      <p className="section-kicker">MORE WAYS TO SEE YOURSELF HERE</p>
      <h2>Different women.<br />Different stories.<br /><span>Same possibility.</span></h2>
      <p>Dating does not have one look. TUNU is for adult women across backgrounds, styles and stages of life who want a space where lesbian connection is the point, not an afterthought.</p>
      <button type="button" className="pill-button" onClick={requestInstall}>Install TUNU <ArrowUpRightIcon size={15} /></button>
    </div>
    <div className="community-collage">
      <figure className="community-photo photo-a"><img src="https://images.pexels.com/photos/5838312/pexels-photo-5838312.jpeg?auto=compress&cs=tinysrgb&w=1200" alt="A diverse couple sharing a tender moment" /></figure>
      <figure className="community-photo photo-b"><img src="https://images.pexels.com/photos/9049730/pexels-photo-9049730.jpeg?auto=compress&cs=tinysrgb&w=1000" alt="Two women smiling and taking a selfie together" /></figure>
      <div className="community-badge">made for women<br />who love women ✳</div>
    </div>
  </section>

  <section className="safety" id="safety">
    <div className="shell safety-inner">
      <div className="safety-copy">
        <p className="section-kicker">YOUR HEART. YOUR TERMS.</p>
        <h2>Fun should still feel <span>safe.</span></h2>
        <p>Good dating starts with confidence. TUNU is being designed with privacy, profile controls and clear ways to deal with unwanted behaviour from the beginning.</p>
        <span className="dev-note">TUNU is in development. Photo privacy, blocking and reporting are available; profile verification is planned.</span>
      </div>
      <div className="safety-list">
        <details open>
          <summary><span>01</span> Choose what you share <b>+</b></summary>
          <p>Thoughtful profile visibility and privacy controls, so you can decide how you show up and what others see.</p>
        </details>
        <details>
          <summary><span>02</span> More confidence in who you meet <b>+</b></summary>
          <p>Profile verification is planned to help members make more informed choices about who they connect with.</p>
        </details>
        <details>
          <summary><span>03</span> Boundaries that are easy to enforce <b>+</b></summary>
          <p>Blocking and reporting are built into profiles and conversations so support is never far away.</p>
        </details>
      </div>
    </div>
  </section>

  <section className="closing shell">
    <div className="closing-card">
      <div>
        <p className="section-kicker">YOUR NEXT HELLO COULD BE A GOOD ONE</p>
        <h2>Meet someone<br /><span>worth deleting the app for.</span></h2>
        <p>Easy to join. Fun to use. Built for lesbian connection.</p>
        <button type="button" className="pill-button dark" onClick={requestInstall}>Install TUNU <ArrowUpRightIcon size={15} /></button>
      </div>
      <figure>
        <img src="https://images.pexels.com/photos/4757887/pexels-photo-4757887.jpeg?auto=compress&cs=tinysrgb&w=1200" alt="Two women enjoying a date together" />
      </figure>
    </div>
  </section>
</main>

<footer className="shell">
  <div className="footer-main">
    <div>
      <a className="wordmark footer-logo" href="#">
        <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" style={{ display: "block", width: 132, height: "auto" }} />
      </a>
      <p>Lesbian dating, made to feel easy.</p>
    </div>
    <div className="footer-links">
      <div><strong>TUNU</strong><a href="#why-tunu">Why TUNU</a><a href="#how-it-works">How it works</a><a href="#safety">Safety</a></div>
      <div><strong>Help</strong><button onClick={() => openInfo("guidelines")}>Guidelines</button><button onClick={() => openInfo("support")}>Support</button><button onClick={() => openInfo("privacy")}>Privacy</button></div>
      <div><strong>Legal</strong><button onClick={() => openInfo("terms")}>Terms</button><span>18+ only</span></div>
    </div>
  </div>
  <div className="footer-bottom"><span>© <span id="year">2026</span> TUNU</span><span>Made for women who love women.</span></div>
</footer>

<dialog ref={dialog} aria-labelledby="dialog-title" onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.current?.close();}}}>
<button className="dialog-close" aria-label="Close dialog" onClick={()=>dialog.current?.close()}><X size={20} strokeWidth={1.8} absoluteStrokeWidth aria-hidden="true" /></button>
<span className="dialog-flower" aria-hidden="true">✳</span><p className="section-kicker">TUNU IS TAKING SHAPE</p><h2 id="dialog-title">{info[0]}</h2><p>{info[1]}</p><button className="pill-button" onClick={()=>dialog.current?.close()}>Back to TUNU <ArrowLeftIcon size={14} /></button>
</dialog></div>;
}
