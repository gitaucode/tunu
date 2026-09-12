"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./onboarding.module.css";

const INTEREST_GROUPS = [
  ["Everyday", [["coffee", "Coffee"], ["books", "Books"], ["quiet_nights", "Quiet nights"], ["pets", "Pets"]]],
  ["Creativity", [["photography", "Photography"], ["art", "Art"], ["music", "Music"], ["movies", "Movies"]]],
  ["Food & going out", [["food", "Food"], ["nightlife", "Nightlife"], ["beach", "Beach days"]]],
  ["Active & outdoors", [["fitness", "Fitness"], ["hiking", "Hiking"], ["travel", "Travel"], ["gaming", "Gaming"]]],
] as const;

const INTENTIONS = [
  ["long_term", "Long-term relationship"],
  ["long_open_short", "Long-term, open to short"],
  ["dating", "Dating, seeing where it goes"],
  ["short_open_long", "Short-term, open to long"],
  ["casual", "Something casual"],
  ["figuring_out", "Still figuring it out"],
] as const;

const TOTAL_STEPS = 8;

function maskBirthday(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)} / ${digits.slice(2)}`;
  return `${digits.slice(0, 2)} / ${digits.slice(2, 4)} / ${digits.slice(4)}`;
}

function birthdayToIso(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 8) return null;
  const month = Number(digits.slice(0, 2));
  const day = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900) return null;
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) return null;
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

export default function ProfileForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [displayName, setDisplayName] = useState(initialName);
  const [birthdayInput, setBirthdayInput] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [city, setCity] = useState("");
  const [countryCode, setCountryCode] = useState("KE");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [maxDistanceKm, setMaxDistanceKm] = useState(50);
  const [minAge, setMinAge] = useState(24);
  const [maxAge, setMaxAge] = useState(45);
  const [datingIntention, setDatingIntention] = useState("long_term");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [bio, setBio] = useState("");
  const [promptAnswer, setPromptAnswer] = useState("");

  const progress = useMemo(() => Math.round(((step + 1) / TOTAL_STEPS) * 100), [step]);

  function toggleInterest(id: string) {
    setSelectedInterests((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < 10 ? [...current, id] : current);
  }

  function goBack() {
    setError("");
    if (showWelcome) {
      setShowWelcome(false);
      return;
    }
    if (step === 0) {
      router.back();
      return;
    }
    setStep((value) => Math.max(0, value - 1));
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) {
      setError("Location sharing is not available in this browser.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setLocating(false);
      },
      () => {
        setError("Location was not shared. You can continue with your city.");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  function validateCurrentStep() {
    setError("");
    if (step === 0 && (displayName.trim().length < 2 || displayName.trim().length > 40)) {
      setError("Use a name between 2 and 40 characters.");
      return false;
    }
    if (step === 1) {
      const iso = birthdayToIso(birthdayInput);
      if (!iso) {
        setError("Enter your birthday as MM / DD / YYYY.");
        return false;
      }
      setDateOfBirth(iso);
    }
    if (step === 2 && !city.trim()) {
      setError("Add your city.");
      return false;
    }
    if (step === 4 && (minAge < 18 || maxAge < minAge || maxAge > 99)) {
      setError("Check your preferred age range.");
      return false;
    }
    if (step === 6 && selectedInterests.length < 3) {
      setError("Choose at least 3 interests.");
      return false;
    }
    if (step === 7 && bio.trim().length < 20) {
      setError("Write at least 20 characters about yourself.");
      return false;
    }
    return true;
  }

  async function next() {
    if (!validateCurrentStep()) return;

    if (step === 0) {
      setShowWelcome(true);
      return;
    }

    if (step < TOTAL_STEPS - 1) {
      setStep((value) => value + 1);
      return;
    }

    setLoading(true);
    const response = await fetch("/api/onboarding/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: displayName.trim(),
        dateOfBirth,
        city: city.trim(),
        countryCode,
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        bio: bio.trim(),
        datingIntention,
        minAge,
        maxAge,
        maxDistanceKm,
        interests: selectedInterests,
        promptKey: promptAnswer.trim() ? "ideal_first_date" : null,
        promptAnswer: promptAnswer.trim() || null,
      }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string };
    setLoading(false);
    if (!response.ok) {
      setError(data.error || "We could not save your profile.");
      return;
    }
    router.push("/onboarding/photos");
  }

  function continueFromWelcome() {
    setShowWelcome(false);
    setStep(1);
  }

  return (
    <div className={styles.flowShell}>
      <div className={styles.flowTopbar}>
        <button type="button" className={styles.iconBack} onClick={goBack} aria-label="Go back">←</button>
        <div className={styles.progressTrack} aria-label={`Step ${step + 1} of ${TOTAL_STEPS}`}>
          <span style={{ width: `${progress}%` }} />
        </div>
        <div className={styles.topSpacer} />
      </div>

      <div className={styles.flowBody}>
        {step === 0 && (
          <section className={styles.stepScreen}>
            <h1>What should we call you?</h1>
            <input className={styles.bigInput} value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={40} autoFocus />
            <p className={styles.helper}>This is how it&apos;ll appear on your profile.</p>
          </section>
        )}

        {step === 1 && (
          <section className={styles.stepScreen}>
            <h1>When&apos;s your birthday?</h1>
            <input
              className={styles.birthdayInput}
              type="text"
              inputMode="numeric"
              autoComplete="bday"
              placeholder="MM / DD / YYYY"
              value={birthdayInput}
              onChange={(event) => setBirthdayInput(maskBirthday(event.target.value))}
              maxLength={14}
              autoFocus
            />
            <p className={styles.helper}>Your profile shows your age, not your birthday.</p>
          </section>
        )}

        {step === 2 && (
          <section className={styles.stepScreen}>
            <h1>Where are you based?</h1>
            <input className={styles.bigInput} placeholder="Mombasa" value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} autoFocus />
            <select className={styles.bigSelect} value={countryCode} onChange={(event) => setCountryCode(event.target.value)}>
              <option value="KE">Kenya</option><option value="UG">Uganda</option><option value="TZ">Tanzania</option><option value="RW">Rwanda</option><option value="ZA">South Africa</option><option value="GB">United Kingdom</option><option value="US">United States</option><option value="CA">Canada</option>
            </select>
            <button type="button" className={styles.locationButton} onClick={useDeviceLocation} disabled={locating}>{locating ? "Locating…" : coords ? "Location added ✓" : "Use my location"}</button>
            <p className={styles.helper}>Your exact location is never shown on your profile.</p>
          </section>
        )}

        {step === 3 && (
          <section className={styles.stepScreen}>
            <h1>Your distance preference?</h1>
            <p className={styles.lead}>How far would you go to meet someone worth meeting?</p>
            <div className={styles.sliderHeader}><strong>Maximum distance</strong><span>{maxDistanceKm} km</span></div>
            <input className={styles.range} type="range" min="5" max="250" step="5" value={maxDistanceKm} onChange={(event) => setMaxDistanceKm(Number(event.target.value))} />
            <p className={styles.bottomNote}>You can change this later in Settings.</p>
          </section>
        )}

        {step === 4 && (
          <section className={styles.stepScreen}>
            <h1>What age range feels right?</h1>
            <p className={styles.lead}>Choose the ages you&apos;d like TUNU to prioritize.</p>
            <div className={styles.ageGrid}>
              <label><span>Minimum</span><input type="number" min="18" max="99" value={minAge} onChange={(event) => setMinAge(Number(event.target.value))} /></label>
              <label><span>Maximum</span><input type="number" min="18" max="99" value={maxAge} onChange={(event) => setMaxAge(Number(event.target.value))} /></label>
            </div>
          </section>
        )}

        {step === 5 && (
          <section className={styles.stepScreen}>
            <h1>What are you looking for?</h1>
            <p className={styles.lead}>All good if it changes. Pick what feels closest right now.</p>
            <div className={styles.choiceGrid}>
              {INTENTIONS.map(([id, label]) => (
                <button key={id} type="button" className={datingIntention === id ? styles.choiceActive : styles.choiceCard} onClick={() => setDatingIntention(id)}>{label}</button>
              ))}
            </div>
          </section>
        )}

        {step === 6 && (
          <section className={styles.stepScreen}>
            <h1>What are you into?</h1>
            <p className={styles.lead}>Add 3 to 10 interests to help you find people who share what you love.</p>
            {selectedInterests.length ? <div className={styles.selectedStrip}>{selectedInterests.map((id) => {
              const label = INTEREST_GROUPS.flatMap(([, items]) => items).find(([itemId]) => itemId === id)?.[1] || id;
              return <button type="button" key={id} onClick={() => toggleInterest(id)}>{label} ×</button>;
            })}</div> : null}
            <div className={styles.interestSections}>
              {INTEREST_GROUPS.map(([group, items]) => <div key={group}><h2>{group}</h2><div className={styles.chips}>{items.map(([id, label]) => <button type="button" key={id} className={selectedInterests.includes(id) ? styles.chipActive : styles.chip} onClick={() => toggleInterest(id)}>{label}</button>)}</div></div>)}
            </div>
          </section>
        )}

        {step === 7 && (
          <section className={styles.stepScreen}>
            <h1>Share more about yourself</h1>
            <p className={styles.lead}>Give someone something real to start a conversation with.</p>
            <label className={styles.storyCard}><span>About me</span><textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={500} placeholder="Introduce yourself in a few lines…" /></label>
            <label className={styles.storyCard}><span>My ideal first date…</span><textarea value={promptAnswer} onChange={(event) => setPromptAnswer(event.target.value)} maxLength={280} placeholder="Optional" /></label>
            <div className={styles.tipCard}>A short, specific intro usually gives someone a much easier reason to say hello.</div>
          </section>
        )}

        {error ? <p className={styles.flowError}>{error}</p> : null}
      </div>

      <div className={styles.bottomBar}>
        <button type="button" className={styles.nextButton} onClick={next} disabled={loading}>{loading ? "Saving…" : step === TOTAL_STEPS - 1 ? "Continue to photos" : "Next"}</button>
      </div>

      {showWelcome ? (
        <div className={styles.welcomeCard} role="dialog" aria-modal="true" aria-labelledby="welcome-title">
          <div className={styles.welcomePanel}>
            <h2 id="welcome-title">Welcome, {displayName.trim()}!</h2>
            <p>There&apos;s a lot out there to discover. Let&apos;s get your profile set up first.</p>
            <button type="button" className={styles.welcomePrimary} onClick={continueFromWelcome}>Let&apos;s go</button>
            <button type="button" className={styles.welcomeSecondary} onClick={() => setShowWelcome(false)}>Edit name</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
