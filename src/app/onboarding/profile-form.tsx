"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./onboarding.module.css";

const INTERESTS = [
  ["coffee", "Coffee"], ["books", "Books"], ["travel", "Travel"], ["photography", "Photography"],
  ["music", "Music"], ["movies", "Movies"], ["art", "Art"], ["food", "Food"],
  ["fitness", "Fitness"], ["hiking", "Hiking"], ["beach", "Beach days"], ["gaming", "Gaming"],
  ["pets", "Pets"], ["nightlife", "Nightlife"], ["quiet_nights", "Quiet nights"],
] as const;

const stepCopy = [
  ["01", "About you", "Start with the basics."],
  ["02", "Your location", "Enough to make discovery useful."],
  ["03", "What you want", "Set the kind of connection you want to find."],
  ["04", "Your personality", "Give someone a reason to say hello."],
] as const;

export default function ProfileForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationStatus, setLocationStatus] = useState("");

  function toggleInterest(id: string) {
    setSelectedInterests((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < 8 ? [...current, id] : current);
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) {
      setLocationStatus("Location sharing is not available in this browser.");
      return;
    }
    setLocating(true);
    setLocationStatus("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
        setLocationStatus("Location added for distance matching. Your exact coordinates are never shown on your profile.");
        setLocating(false);
      },
      () => {
        setLocationStatus("Location was not shared. You can continue using your city only.");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  function validateStep(form: HTMLFormElement, stepIndex: number) {
    const section = form.querySelector(`[data-step="${stepIndex}"]`);
    const fields = Array.from(section?.querySelectorAll("input,select,textarea") || []) as Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;
    for (const field of fields) {
      if (!field.checkValidity()) {
        field.reportValidity();
        return false;
      }
    }
    if (stepIndex === 3 && selectedInterests.length < 3) {
      setError("Choose at least 3 interests.");
      return false;
    }
    setError("");
    return true;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;

    if (!validateStep(formElement, step)) return;
    if (step < 3) {
      setStep((value) => value + 1);
      return;
    }

    setError("");
    const form = new FormData(formElement);
    setLoading(true);
    const response = await fetch("/api/onboarding/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: form.get("displayName"),
        dateOfBirth: form.get("dateOfBirth"),
        city: form.get("city"),
        countryCode: form.get("countryCode"),
        latitude: coords?.latitude ?? null,
        longitude: coords?.longitude ?? null,
        bio: form.get("bio"),
        datingIntention: form.get("datingIntention"),
        minAge: Number(form.get("minAge")),
        maxAge: Number(form.get("maxAge")),
        maxDistanceKm: Number(form.get("maxDistanceKm")),
        interests: selectedInterests,
      }),
    });
    const data = await response.json().catch(() => ({})) as { error?: string; matched?: boolean };
    setLoading(false);

    if (!response.ok) {
      setError(data.error || "We could not save your profile.");
      return;
    }

    router.push("/onboarding/photos");
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form} noValidate>
      <div className={styles.progress} aria-label={`Step ${step + 1} of 6`}>
        {[0,1,2,3,4,5].map((item) => <span key={item} className={item <= step ? styles.active : undefined}></span>)}
      </div>

      <div>
        <div className={styles.eyebrow}>STEP {stepCopy[step][0]} OF 06 · {stepCopy[step][1].toUpperCase()}</div>
        <h2 className={styles.stepTitle}>{stepCopy[step][2]}</h2>
      </div>

      <section data-step="0" hidden={step !== 0}>
        <div className={styles.twoCol}>
          <label>
            Display name
            <input name="displayName" type="text" defaultValue={initialName} minLength={2} maxLength={40} required />
          </label>
          <label>
            Date of birth
            <input name="dateOfBirth" type="date" required />
          </label>
        </div>
        <p className={styles.notice}>Violet is for adults 18 and over. Your full date of birth is never shown on your profile.</p>
      </section>

      <section data-step="1" hidden={step !== 1}>
        <div className={styles.twoCol}>
          <label>
            City
            <input name="city" type="text" placeholder="Mombasa" maxLength={80} required />
          </label>
          <label>
            Country
            <select name="countryCode" defaultValue="KE">
              <option value="KE">Kenya</option><option value="UG">Uganda</option><option value="TZ">Tanzania</option><option value="RW">Rwanda</option><option value="ZA">South Africa</option><option value="GB">United Kingdom</option><option value="US">United States</option><option value="CA">Canada</option>
            </select>
          </label>
        </div>

        <div className={styles.locationAssist}>
          <div><strong>Use distance matching</strong><p>Optional. Violet stores coordinates privately so distance filters can work. Other members only see your city or approximate distance.</p></div>
          <button type="button" onClick={useDeviceLocation} disabled={locating}>{locating ? "Locating…" : coords ? "Location added" : "Use my location"}</button>
        </div>
        {locationStatus ? <p className={coords ? styles.locationSuccess : styles.locationNote}>{locationStatus}</p> : null}

        <label>
          Discovery distance
          <select name="maxDistanceKm" defaultValue="50">
            <option value="10">Within 10 km</option><option value="25">Within 25 km</option><option value="50">Within 50 km</option><option value="100">Within 100 km</option><option value="250">Within 250 km</option><option value="500">Within 500 km</option>
          </select>
        </label>
        <p className={styles.notice}>If you skip device location, Violet can still use your city and other preferences.</p>
      </section>

      <section data-step="2" hidden={step !== 2}>
        <label>
          What are you looking for?
          <select name="datingIntention" defaultValue="long_term">
            <option value="long_term">Long-term relationship</option>
            <option value="dating">Dating and seeing where it goes</option>
            <option value="casual">Something casual</option>
            <option value="friendship">Friendship first</option>
          </select>
        </label>
        <div className={styles.twoCol}>
          <label>
            Minimum age
            <input name="minAge" type="number" min={18} max={99} defaultValue={24} required />
          </label>
          <label>
            Maximum age
            <input name="maxAge" type="number" min={18} max={99} defaultValue={45} required />
          </label>
        </div>
      </section>

      <section data-step="3" hidden={step !== 3}>
        <label>
          A little about you
          <textarea name="bio" rows={4} minLength={20} maxLength={500} placeholder="What would you want another woman to know before saying hello?" required />
        </label>
        <fieldset className={styles.fieldset}>
          <legend>Your interests <span>Choose 3 to 8</span></legend>
          <div className={styles.chips}>
            {INTERESTS.map(([id, label]) => {
              const active = selectedInterests.includes(id);
              return <button key={id} type="button" className={active ? styles.chipActive : styles.chip} onClick={() => toggleInterest(id)}>{label}</button>;
            })}
          </div>
        </fieldset>
      </section>

      {error ? <p className={styles.error}>{error}</p> : null}

      <div className={styles.formNav}>
        {step > 0 ? <button type="button" className={styles.secondary} onClick={() => { setError(""); setStep((value) => value - 1); }}>Back</button> : <span />}
        <button className={styles.primary} type="submit" disabled={loading}>{loading ? "Saving…" : step === 3 ? "Continue to photos" : "Continue"}</button>
      </div>
    </form>
  );
}
