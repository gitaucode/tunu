"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  PRODUCT_INTEREST_OPTIONS,
  PRODUCT_INTENTION_OPTIONS,
  PRODUCT_PROMPT_OPTIONS,
  type ProductSettings,
} from "@/lib/product-settings";
import styles from "./onboarding.module.css";

const INTEREST_GROUPS = [
  ["Everyday", PRODUCT_INTEREST_OPTIONS.filter(([id]) => ["coffee", "books", "quiet_nights", "pets"].includes(id))],
  ["Creativity", PRODUCT_INTEREST_OPTIONS.filter(([id]) => ["photography", "art", "music", "movies"].includes(id))],
  ["Food & going out", PRODUCT_INTEREST_OPTIONS.filter(([id]) => ["food", "nightlife", "beach"].includes(id))],
  ["Active & outdoors", PRODUCT_INTEREST_OPTIONS.filter(([id]) => ["fitness", "hiking", "travel", "gaming"].includes(id))],
] as const;

const TOTAL_STEPS = 8;

export type ProfileFormInitialData = {
  displayName: string;
  dateOfBirth: string;
  city: string;
  countryCode: string;
  coords: { latitude: number; longitude: number } | null;
  bio: string;
  datingIntention: string;
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;
  interests: string[];
  promptAnswer: string;
};

type ProfileDraft = ProfileFormInitialData & {
  step: number;
  birthdayInput: string;
};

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

function isoToBirthday(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[2]} / ${match[3]} / ${match[1]}` : "";
}

function birthdayInputIssue(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length >= 2) {
    const month = Number(digits.slice(0, 2));
    if (month < 1 || month > 12) return "Start with the month, not the day. Example: 05 / 24 / 1998.";
  }
  if (digits.length >= 4) {
    const day = Number(digits.slice(2, 4));
    if (day < 1 || day > 31) return "That day doesn’t look right. Enter month first, then day, then year.";
  }
  return null;
}

function getInterestLabel(id: string) {
  for (const group of INTEREST_GROUPS) {
    for (const item of group[1]) {
      if (item[0] === id) return item[1];
    }
  }
  return id;
}

export default function ProfileForm({
  userId,
  initialName,
  initialData,
  productSettings,
}: {
  userId: string;
  initialName: string;
  initialData?: ProfileFormInitialData;
  productSettings: ProductSettings;
}) {
  const router = useRouter();
  const draftKey = `tunu:onboarding-draft:${userId}`;
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  const [displayName, setDisplayName] = useState(initialData?.displayName || initialName);
  const [birthdayInput, setBirthdayInput] = useState(isoToBirthday(initialData?.dateOfBirth || ""));
  const [dateOfBirth, setDateOfBirth] = useState(initialData?.dateOfBirth || "");
  const [city, setCity] = useState(initialData?.city || "");
  const [countryCode, setCountryCode] = useState(initialData?.countryCode || "KE");
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(initialData?.coords || null);
  const [locating, setLocating] = useState(false);
  const [maxDistanceKm, setMaxDistanceKm] = useState(initialData?.maxDistanceKm ?? productSettings.onboardingDefaultDistanceKm);
  const [minAge, setMinAge] = useState(initialData?.minAge ?? productSettings.onboardingDefaultMinAge);
  const [maxAge, setMaxAge] = useState(initialData?.maxAge ?? productSettings.onboardingDefaultMaxAge);
  const [datingIntention, setDatingIntention] = useState(initialData?.datingIntention || productSettings.onboardingDefaultIntention);
  const [selectedInterests, setSelectedInterests] = useState<string[]>(initialData?.interests || []);
  const [bio, setBio] = useState(initialData?.bio || "");
  const [promptAnswer, setPromptAnswer] = useState(initialData?.promptAnswer || "");

  const progress = useMemo(() => Math.round(((step + 1) / TOTAL_STEPS) * 100), [step]);
  const birthdayIssue = useMemo(() => birthdayInputIssue(birthdayInput), [birthdayInput]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as Partial<ProfileDraft>;
      if (typeof draft.displayName === "string") setDisplayName(draft.displayName);
      if (typeof draft.birthdayInput === "string") setBirthdayInput(draft.birthdayInput);
      if (typeof draft.dateOfBirth === "string") setDateOfBirth(draft.dateOfBirth);
      if (typeof draft.city === "string") setCity(draft.city);
      if (typeof draft.countryCode === "string") setCountryCode(draft.countryCode);
      if (draft.coords === null || (Number.isFinite(draft.coords?.latitude) && Number.isFinite(draft.coords?.longitude))) {
        setCoords(draft.coords as ProfileDraft["coords"]);
      }
      if (Number.isFinite(draft.maxDistanceKm)) setMaxDistanceKm(Number(draft.maxDistanceKm));
      if (Number.isFinite(draft.minAge)) setMinAge(Number(draft.minAge));
      if (Number.isFinite(draft.maxAge)) setMaxAge(Number(draft.maxAge));
      if (typeof draft.datingIntention === "string") setDatingIntention(draft.datingIntention);
      if (Array.isArray(draft.interests)) setSelectedInterests(draft.interests.filter((item): item is string => typeof item === "string"));
      if (typeof draft.bio === "string") setBio(draft.bio);
      if (typeof draft.promptAnswer === "string") setPromptAnswer(draft.promptAnswer);
      if (Number.isInteger(draft.step)) setStep(Math.min(TOTAL_STEPS - 1, Math.max(0, Number(draft.step))));
    } catch {
      window.localStorage.removeItem(draftKey);
    } finally {
      setDraftReady(true);
    }
  }, [draftKey]);

  useEffect(() => {
    if (!draftReady) return;
    const draft: ProfileDraft = {
      step,
      displayName,
      birthdayInput,
      dateOfBirth,
      city,
      countryCode,
      coords,
      maxDistanceKm,
      minAge,
      maxAge,
      datingIntention,
      interests: selectedInterests,
      bio,
      promptAnswer,
    };
    try {
      window.localStorage.setItem(draftKey, JSON.stringify(draft));
    } catch {}
  }, [bio, birthdayInput, city, coords, countryCode, dateOfBirth, datingIntention, displayName, draftKey, draftReady, maxAge, maxDistanceKm, minAge, promptAnswer, selectedInterests, step]);

  function toggleInterest(id: string) {
    setSelectedInterests((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < productSettings.onboardingMaxInterests ? [...current, id] : current);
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
      const digits = birthdayInput.replace(/\D/g, "");
      if (birthdayIssue) {
        setError(birthdayIssue);
        return false;
      }
      if (digits.length !== 8) {
        setError("Enter all 8 digits: month, day, then 4-digit year. Example: 05 / 24 / 1998.");
        return false;
      }
      const iso = birthdayToIso(birthdayInput);
      if (!iso) {
        setError("That date doesn’t exist. Check the month, day and year, then try again.");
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
    if (step === 6 && selectedInterests.length < productSettings.onboardingMinInterests) {
      setError(`Choose at least ${productSettings.onboardingMinInterests} interest${productSettings.onboardingMinInterests === 1 ? "" : "s"}.`);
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
    try {
      const response = await fetch("/api/onboarding/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(), dateOfBirth, city: city.trim(), countryCode,
          latitude: coords?.latitude ?? null, longitude: coords?.longitude ?? null,
          bio: bio.trim(), datingIntention, minAge, maxAge, maxDistanceKm,
          interests: selectedInterests,
          promptKey: promptAnswer.trim() ? productSettings.onboardingPromptKey : null,
          promptAnswer: promptAnswer.trim() || null,
        }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        if (response.status === 409) {
          try { window.localStorage.removeItem(draftKey); } catch {}
          router.push("/app/swipe");
          router.refresh();
          return;
        }
        setError(data.error || "We could not save your profile.");
        return;
      }
      try { window.localStorage.removeItem(draftKey); } catch {}
      router.push("/onboarding/photos");
    } catch {
      setError("We couldn’t confirm your profile was saved. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.flowShell}>
      <div className={styles.flowTopbar}>
        <button type="button" className={styles.iconBack} onClick={goBack} aria-label="Go back">←</button>
        <div className={styles.progressTrack} aria-label={`Step ${step + 1} of ${TOTAL_STEPS}`}><span style={{ width: `${progress}%` }} /></div>
        <div className={styles.topSpacer} />
      </div>

      <div className={styles.flowBody}>
        {step === 0 && <section className={styles.stepScreen}><h1>What should we call you?</h1><input className={styles.bigInput} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} autoFocus /><p className={styles.helper}>This is how it&apos;ll appear on your profile.</p></section>}

        {step === 1 && <section className={styles.stepScreen}><h1>When&apos;s your birthday?</h1><input className={styles.bigDate} type="text" inputMode="numeric" autoComplete="bday" placeholder="MM / DD / YYYY" value={birthdayInput} onChange={(e) => { setBirthdayInput(maskBirthday(e.target.value)); setError(""); }} maxLength={14} autoFocus /><p className={styles.helper}><strong>Month first, then day, then year.</strong><br />Example: 05 / 24 / 1998. Your profile only shows your age.</p>{birthdayIssue ? <p style={{ margin: 0, padding: "12px 14px", borderRadius: 14, background: "#fff0ee", color: "#9a392f", fontSize: 14, fontWeight: 800, lineHeight: 1.45 }}>{birthdayIssue}</p> : null}</section>}

        {step === 2 && <section className={styles.stepScreen}><h1>Where are you based?</h1><input className={styles.bigInput} placeholder="Mombasa" value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} autoFocus /><select className={styles.bigSelect} value={countryCode} onChange={(e) => setCountryCode(e.target.value)}><option value="KE">Kenya</option><option value="UG">Uganda</option><option value="TZ">Tanzania</option><option value="RW">Rwanda</option><option value="ZA">South Africa</option><option value="GB">United Kingdom</option><option value="US">United States</option><option value="CA">Canada</option></select><button type="button" className={styles.locationButton} onClick={useDeviceLocation} disabled={locating}>{locating ? "Locating…" : coords ? "Location added ✓" : "Use my location"}</button><p className={styles.helper}>Your exact location is never shown on your profile.</p></section>}

        {step === 3 && <section className={styles.stepScreen}><h1>Your distance preference?</h1><p className={styles.lead}>How far would you go to meet someone worth meeting?</p><div className={styles.sliderHeader}><strong>Maximum distance</strong><span>{maxDistanceKm} km</span></div><input className={styles.range} type="range" min="5" max="250" step="5" value={maxDistanceKm} onChange={(e) => setMaxDistanceKm(Number(e.target.value))} /><p className={styles.bottomNote}>You can change this later in Settings.</p></section>}

        {step === 4 && <section className={styles.stepScreen}><h1>What age range feels right?</h1><p className={styles.lead}>Choose the ages you&apos;d like TUNU to prioritize.</p><div className={styles.ageGrid}><label><span>Minimum</span><input type="number" min="18" max="99" value={minAge} onChange={(e) => setMinAge(Number(e.target.value))} /></label><label><span>Maximum</span><input type="number" min="18" max="99" value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))} /></label></div></section>}

        {step === 5 && <section className={styles.stepScreen}><h1>What are you looking for?</h1><p className={styles.lead}>All good if it changes. Pick what feels closest right now.</p><div className={styles.choiceGrid}>{PRODUCT_INTENTION_OPTIONS.filter(([id]) => productSettings.onboardingIntentionIds.includes(id)).map(([id,label]) => <button key={id} type="button" className={datingIntention === id ? styles.choiceActive : styles.choiceCard} onClick={() => setDatingIntention(id)}>{label}</button>)}</div></section>}

        {step === 6 && <section className={styles.stepScreen}><h1>What are you into?</h1><p className={styles.lead}>Add {productSettings.onboardingMinInterests} to {productSettings.onboardingMaxInterests} interests to help you find people who share what you love.</p>{selectedInterests.length ? <div className={styles.selectedStrip}>{selectedInterests.map((id) => <button type="button" key={id} onClick={() => toggleInterest(id)}>{getInterestLabel(id)} ×</button>)}</div> : null}<div className={styles.interestSections}>{INTEREST_GROUPS.map(([group,items]) => { const visibleItems = items.filter(([id]) => productSettings.onboardingInterestIds.includes(id)); return visibleItems.length ? <div key={group}><h2>{group}</h2><div className={styles.chips}>{visibleItems.map(([id,label]) => <button type="button" key={id} className={selectedInterests.includes(id) ? styles.chipActive : styles.chip} onClick={() => toggleInterest(id)}>{label}</button>)}</div></div> : null; })}</div></section>}

        {step === 7 && <section className={styles.stepScreen}><h1>Share more about yourself</h1><p className={styles.lead}>Give someone something real to start a conversation with.</p><label className={styles.storyCard}><span>About me</span><textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} placeholder="Introduce yourself in a few lines…" /></label><label className={styles.storyCard}><span>{PRODUCT_PROMPT_OPTIONS.find(([id]) => id === productSettings.onboardingPromptKey)?.[1] || "A little more about you..."}</span><textarea value={promptAnswer} onChange={(e) => setPromptAnswer(e.target.value)} maxLength={280} placeholder="Optional" /></label><div className={styles.tipCard}>A short, specific intro usually gives someone a much easier reason to say hello.</div></section>}

        {error ? <p className={styles.flowError}>{error}</p> : null}
      </div>

      <div className={styles.bottomBar}><button type="button" className={styles.nextButton} onClick={next} disabled={loading}>{loading ? "Saving…" : step === TOTAL_STEPS - 1 ? "Continue to photos" : "Next"}</button></div>

      {showWelcome ? <div className={styles.welcomeCard} role="dialog" aria-modal="true"><h2>Welcome, {displayName.trim()}!</h2><p>There&apos;s a lot out there to discover. Let&apos;s get your profile set up first.</p><button type="button" onClick={() => { setShowWelcome(false); setStep(1); }}>Let&apos;s go</button><button type="button" className={styles.secondaryWelcome} onClick={() => setShowWelcome(false)}>Edit name</button></div> : null}
    </div>
  );
}
