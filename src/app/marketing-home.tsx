"use client";

import { useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Crown,
  Eye,
  Gift,
  Heart,
  LockKeyhole,
  Menu,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
} from "lucide-react";
import "./marketing.css";

const infoContent: Record<string, [string, string]> = {
  privacy: [
    "Your privacy matters.",
    "TUNU stores account, profile, photo and message information needed to provide the dating service. Members can control photo visibility and use blocking and reporting tools. TUNU is currently in beta and a fuller public privacy policy will be published as the service expands.",
  ],
  terms: [
    "Dating, with a few ground rules.",
    "TUNU is for adults aged 18 and over. Beta access is provided as the product continues to improve. Members are expected to use the service lawfully, honestly and respectfully.",
  ],
  guidelines: [
    "Room for you. Respect for everyone.",
    "Be honest about who you are, respect other people’s boundaries and treat every connection with care. Harassment, hate, impersonation, coercion and unwanted pressure are not welcome on TUNU.",
  ],
  support: [
    "Need help?",
    "TUNU includes in-product blocking and reporting tools for member safety. Additional support channels are being expanded during beta.",
  ],
};

export default function MarketingHome() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [info, setInfo] = useState<[string, string]>(["", ""]);
  const dialog = useRef<HTMLDialogElement>(null);

  function requestInstall() {
    window.dispatchEvent(new Event("tunu:request-install"));
  }

  function openInfo(key: string) {
    setInfo(infoContent[key]);
    dialog.current?.showModal();
  }

  return (
    <div className="marketing marketing-v2">
      <header className="mk-header mk-shell">
        <a className="mk-logo" href="#" aria-label="TUNU home">
          <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" />
        </a>

        <nav id="marketing-nav" className={menuOpen ? "open" : ""} aria-label="Main navigation" onClick={() => setMenuOpen(false)}>
          <a href="#product">Product</a>
          <a href="#community">Community</a>
          <a href="#privacy">Privacy</a>
          <a href="#safety">Safety</a>
        </nav>

        <button type="button" className="mk-cta mk-cta-small" onClick={requestInstall}>
          Install TUNU <ArrowUpRight size={15} strokeWidth={2} />
        </button>

        <button
          type="button"
          className="mk-menu"
          aria-label={menuOpen ? "Close navigation" : "Open navigation"}
          aria-expanded={menuOpen}
          aria-controls="marketing-nav"
          onClick={() => setMenuOpen((value) => !value)}
        >
          {menuOpen ? <X size={22} strokeWidth={1.9} /> : <Menu size={22} strokeWidth={1.9} />}
        </button>
      </header>

      <main>
        <section className="mk-hero mk-shell">
          <div className="mk-hero-copy">
            <p className="mk-eyebrow">DATING FOR WOMEN WHO LOVE WOMEN</p>
            <h1>
              Find your person.
              <span>Feel at home.</span>
            </h1>
            <p className="mk-hero-lede">
              TUNU is a dating app built around lesbian connection from the beginning — not added later as a filter.
            </p>
            <div className="mk-hero-actions">
              <button type="button" className="mk-cta" onClick={requestInstall}>
                Install TUNU <ArrowUpRight size={17} strokeWidth={2} />
              </button>
              <a href="#product" className="mk-text-link">See the app</a>
            </div>
            <div className="mk-hero-meta">
              <span>18+ only</span>
              <span>Free core dating experience</span>
              <span>Your photos. Your rules.</span>
            </div>
          </div>

          <div className="mk-hero-stage" aria-label="TUNU community">
            <div className="mk-hero-word" aria-hidden="true">TUNU</div>
            <figure className="mk-hero-photo mk-photo-main">
              <img src="/marketing/tunu-hero-forehead-kiss-v3.webp" alt="Two Black women sharing a tender moment" fetchPriority="high" />
            </figure>
            <figure className="mk-hero-photo mk-photo-side">
              <img src="/marketing/tunu-easy-coffee-date-v2.webp" alt="Two women smiling together over coffee" />
            </figure>
            <div className="mk-hero-note">
              <Heart size={17} fill="currentColor" strokeWidth={0} />
              <span>Made for the whole point: meeting women you actually like.</span>
            </div>
          </div>
        </section>

        <section className="mk-mission">
          <div className="mk-shell mk-mission-grid">
            <p className="mk-eyebrow">WHY TUNU EXISTS</p>
            <h2>We made the dating space we wanted to see.</h2>
            <p>
              A place where women who love women are the whole point — not another preference buried inside a bigger dating app.
            </p>
          </div>
        </section>

        <section className="mk-product mk-shell" id="product">
          <div className="mk-section-head">
            <div>
              <p className="mk-eyebrow">THE ACTUAL APP</p>
              <h2>Dating should feel like dating. Not admin.</h2>
            </div>
            <p>
              Swipe when you want chemistry. Discover when you want options. Match when it is mutual. Talk when you are ready.
            </p>
          </div>

          <div className="mk-product-grid">
            <article className="mk-product-card mk-product-wide">
              <div className="mk-product-copy">
                <span className="mk-card-number">01</span>
                <h3>Swipe when someone catches your eye.</h3>
                <p>Simple decisions, clear profiles and enough personality to give you a reason to stop scrolling.</p>
              </div>
              <div className="mk-phone mk-phone-swipe">
                <div className="mk-phone-top"><span>9:41</span><strong>TUNU</strong><span>•••</span></div>
                <div className="mk-swipe-photo">
                  <img src="/marketing/tunu-easy-affection.webp" alt="" />
                  <div className="mk-swipe-copy"><strong>Amani, 27</strong><span>Mombasa · Coffee · Beach days</span></div>
                </div>
                <div className="mk-swipe-actions"><button aria-label="Pass">×</button><button aria-label="Like">♥</button></div>
              </div>
            </article>

            <article className="mk-product-card">
              <div className="mk-product-copy">
                <span className="mk-card-number">02</span>
                <h3>Discover more than one kind of connection.</h3>
                <p>Browse beyond the next card and notice the people who fit your mood, interests and pace.</p>
              </div>
              <div className="mk-product-image">
                <img src="/marketing/step-profile.webp" alt="TUNU profile and discovery interface" loading="lazy" />
              </div>
            </article>

            <article className="mk-product-card">
              <div className="mk-product-copy">
                <span className="mk-card-number">03</span>
                <h3>Match. Then actually talk.</h3>
                <p>Shared interests and prompts make the first hello less awkward. The rest is between the two of you.</p>
              </div>
              <div className="mk-product-image">
                <img src="/marketing/step-chat.webp" alt="TUNU conversation interface" loading="lazy" />
              </div>
            </article>
          </div>
        </section>

        <section className="mk-statement">
          <div className="mk-shell">
            <p className="mk-eyebrow">THE GOOD PART</p>
            <h2>
              You like her.<br />
              She likes you.<br />
              <span>Suddenly your phone is interesting again.</span>
            </h2>
            <p>That is a match.</p>
          </div>
        </section>

        <section className="mk-community mk-shell" id="community">
          <div className="mk-community-copy">
            <p className="mk-eyebrow">THE PEOPLE ARE THE PRODUCT TOO</p>
            <h2>There isn’t one way to be her.</h2>
            <p>
              TUNU is for adult women with different lives, styles, cities, interests and stories. The common ground is simple: you are here to meet women.
            </p>
            <div className="mk-interest-cloud" aria-label="Example member interests">
              <span>Beach days</span><span>Quiet nights</span><span>Football</span><span>Books</span>
              <span>Sunday drives</span><span>Coffee</span><span>Nightlife</span><span>Travel</span>
            </div>
          </div>

          <div className="mk-community-collage">
            <figure className="mk-community-a">
              <img src="/marketing/tunu-easy-affection.webp" alt="Two women enjoying time together" loading="lazy" />
            </figure>
            <figure className="mk-community-b">
              <img src="/marketing/tunu-easy-coffee-date-v2.webp" alt="Two women smiling over coffee" loading="lazy" />
            </figure>
            <div className="mk-community-tag">different women.<br />same possibility.</div>
          </div>
        </section>

        <section className="mk-privacy" id="privacy">
          <div className="mk-shell mk-privacy-grid">
            <div className="mk-privacy-copy">
              <p className="mk-eyebrow">PRIVACY THAT LIVES IN THE PRODUCT</p>
              <h2>Your photos. Your rules.</h2>
              <p>
                Be public when you want to be seen. Stay private when you do not. Reveal photos after matching or decide person by person.
              </p>
              <div className="mk-privacy-points">
                <span><Eye size={18} /> Public when you choose</span>
                <span><LockKeyhole size={18} /> Private when you choose</span>
                <span><ShieldCheck size={18} /> Block and report when needed</span>
              </div>
            </div>

            <div className="mk-privacy-demo" aria-label="TUNU photo privacy example">
              <div className="mk-demo-title"><span>Profile photos</span><small>Who can see them?</small></div>
              <div className="mk-segmented"><button>Public</button><button className="active">Private</button></div>
              <div className="mk-demo-photo">
                <img src="/marketing/tunu-hero-forehead-kiss-v3.webp" alt="" />
                <div><LockKeyhole size={26} /><strong>Private photo</strong><span>You decide when it is revealed.</span></div>
              </div>
              <div className="mk-reveal-row"><button className="active">After matching</button><button>Ask me first</button></div>
            </div>
          </div>
        </section>

        <section className="mk-culture">
          <div className="mk-shell">
            <p className="mk-eyebrow">DATING IS COMPLICATED ENOUGH</p>
            <div className="mk-culture-lines">
              <p>No guessing whether this app is for you.</p>
              <p>No explaining why you are here.</p>
              <p>No pretending you did not check her profile twice.</p>
            </div>
          </div>
        </section>

        <section className="mk-plus mk-shell" id="plus">
          <div className="mk-plus-card">
            <div className="mk-plus-copy">
              <span className="mk-plus-badge"><Crown size={16} /> TUNU+</span>
              <h2>Want a little more control?</h2>
              <p>
                See who already likes you and get extra discovery controls as they launch. Matching and messaging remain useful on TUNU Free.
              </p>
              <div className="mk-plus-list">
                <span><Check size={17} /> See who likes you</span>
                <span><Check size={17} /> More discovery controls</span>
                <span><Gift size={17} /> Referral rewards during beta</span>
              </div>
            </div>
            <div className="mk-plus-visual">
              <div className="mk-like-stack">
                <div><Sparkles size={20} /><strong>Someone likes you</strong><span>See who with TUNU+</span></div>
                <div><UsersRound size={20} /><strong>Better discovery</strong><span>More control over who you see</span></div>
                <div><Gift size={20} /><strong>Invite a friend</strong><span>Both of you can earn TUNU+ time</span></div>
              </div>
            </div>
          </div>
        </section>

        <section className="mk-safety" id="safety">
          <div className="mk-shell">
            <div className="mk-section-head mk-safety-head">
              <div>
                <p className="mk-eyebrow">YOUR BOUNDARIES BELONG IN THE PRODUCT TOO</p>
                <h2>Safety should not be hidden in the footer.</h2>
              </div>
              <p>Privacy controls, blocking and reporting are part of the experience, not an afterthought.</p>
            </div>
            <div className="mk-safety-grid">
              <article><LockKeyhole size={24} /><h3>Choose what you reveal.</h3><p>Control photo access and how much of yourself is visible.</p></article>
              <article><ShieldCheck size={24} /><h3>Enforce your boundaries.</h3><p>Block or report unwanted behaviour directly from the product.</p></article>
              <article><MessageCircle size={24} /><h3>Talk when it feels right.</h3><p>Matching opens the conversation. You decide what happens after that.</p></article>
            </div>
          </div>
        </section>

        <section className="mk-beta mk-shell">
          <div className="mk-beta-card">
            <div>
              <p className="mk-eyebrow">TUNU IS GROWING WITH ITS MEMBERS</p>
              <h2>Tell us what dating should feel like.</h2>
              <p>Beta is where we listen, learn and make the product better before it gets bigger.</p>
            </div>
            <div className="mk-beta-mark"><img src="/pwa/tunu-mark.svg?v=2" alt="" /></div>
          </div>
        </section>

        <section className="mk-final">
          <div className="mk-shell mk-final-inner">
            <div>
              <p className="mk-eyebrow">YOUR NEXT HELLO</p>
              <h2>Maybe she’s already here.</h2>
              <p>Install TUNU and see who you notice.</p>
              <button type="button" className="mk-cta mk-cta-light" onClick={requestInstall}>
                Install TUNU <ArrowUpRight size={17} strokeWidth={2} />
              </button>
            </div>
            <div className="mk-final-phone">
              <div className="mk-phone mk-phone-final">
                <div className="mk-phone-top"><span>9:41</span><strong>TUNU</strong><span>•••</span></div>
                <img src="/marketing/step-match.webp" alt="TUNU match experience" loading="lazy" />
              </div>
            </div>
          </div>
          <div className="mk-footer-word" aria-hidden="true">TUNU</div>
        </section>
      </main>

      <footer className="mk-footer mk-shell">
        <div className="mk-footer-top">
          <div>
            <a className="mk-footer-logo" href="#">
              <img src="/brand/tunu-lockup-horizontal.svg?v=1" alt="TUNU" />
            </a>
            <p>Dating for women who love women.</p>
          </div>
          <div className="mk-footer-links">
            <div><strong>TUNU</strong><a href="#product">Product</a><a href="#community">Community</a><a href="#privacy">Privacy controls</a><a href="#safety">Safety</a></div>
            <div><strong>Help</strong><button onClick={() => openInfo("guidelines")}>Guidelines</button><button onClick={() => openInfo("support")}>Support</button></div>
            <div><strong>Legal</strong><button onClick={() => openInfo("privacy")}>Privacy</button><button onClick={() => openInfo("terms")}>Terms</button><span>18+ only</span></div>
          </div>
        </div>
        <div className="mk-footer-bottom"><span>© 2026 TUNU</span><span>Made for women who love women.</span></div>
      </footer>

      <dialog
        ref={dialog}
        className="mk-dialog"
        aria-labelledby="dialog-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
              dialog.current?.close();
            }
          }
        }}
      >
        <button type="button" className="mk-dialog-close" aria-label="Close dialog" onClick={() => dialog.current?.close()}><X size={21} /></button>
        <img src="/pwa/tunu-mark.svg?v=2" alt="" className="mk-dialog-mark" />
        <h2 id="dialog-title">{info[0]}</h2>
        <p>{info[1]}</p>
        <button type="button" className="mk-cta" onClick={() => dialog.current?.close()}>Back to TUNU</button>
      </dialog>
    </div>
  );
}
