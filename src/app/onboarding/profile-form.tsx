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

export default function ProfileForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);

  function toggleInterest(id: string) {
    setSelectedInterests((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);

    setLoading(true);
    const response = await fetch("/api/onboarding/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: form.get("displayName"),
        dateOfBirth: form.get("dateOfBirth"),
        city: form.get("city"),
        countryCode: form.get("countryCode"),
        bio: form.get("bio"),
        datingIntention: form.get("datingIntention"),
        minAge: Number(form.get("minAge")),
        maxAge: Number(form.get("maxAge")),
        maxDistanceKm: Number(form.get("maxDistanceKm")),
        interests: selectedInterests,
      }),
    });
    const data = await response.json().catch(() => ({}));
    setLoading(false);

    if (!response.ok) {
      setError(data.error || "We could not save your profile.");
      return;
    }

    router.push("/onboarding/photos");
  }

  return (
    <form onSubmit={handleSubmit} className={styles.form}>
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

      <div className={styles.twoCol}>
        <label>
          City
          <input name="city" type="text" placeholder="Mombasa" maxLength={80} required />
        </label>
        <label>
          Country
          <select name="countryCode" defaultValue="KE">
            <option value="KE">Kenya</option>
            <option value="UG">Uganda</option>
            <option value="TZ">Tanzania</option>
            <option value="RW">Rwanda</option>
            <option value="ZA">South Africa</option>
            <option value="GB">United Kingdom</option>
            <option value="US">United States</option>
            <option value="CA">Canada</option>
          </select>
        </label>
      </div>

      <label>
        A little about you
        <textarea name="bio" rows={4} minLength={20} maxLength={500} placeholder="What would you want another woman to know before saying hello?" required />
      </label>

      <label>
        What are you looking for?
        <select name="datingIntention" defaultValue="long_term">
          <option value="long_term">Long-term relationship</option>
          <option value="dating">Dating and seeing where it goes</option>
          <option value="casual">Something casual</option>
          <option value="friendship">Friendship first</option>
        </select>
      </label>

      <fieldset className={styles.fieldset}>
        <legend>Your interests <span>Choose at least 3</span></legend>
        <div className={styles.chips}>
          {INTERESTS.map(([id, label]) => {
            const active = selectedInterests.includes(id);
            return <button key={id} type="button" className={active ? styles.chipActive : styles.chip} onClick={() => toggleInterest(id)}>{label}</button>;
          })}
        </div>
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Your preferences</legend>
        <div className={styles.threeCol}>
          <label>
            Minimum age
            <input name="minAge" type="number" min={18} max={99} defaultValue={24} required />
          </label>
          <label>
            Maximum age
            <input name="maxAge" type="number" min={18} max={99} defaultValue={45} required />
          </label>
          <label>
            Distance
            <select name="maxDistanceKm" defaultValue="50">
              <option value="10">10 km</option>
              <option value="25">25 km</option>
              <option value="50">50 km</option>
              <option value="100">100 km</option>
              <option value="250">250 km</option>
              <option value="500">500 km</option>
            </select>
          </label>
        </div>
      </fieldset>

      {error ? <p className={styles.error}>{error}</p> : null}
      <button className={styles.primary} type="submit" disabled={loading}>{loading ? "Saving…" : "Continue to photos"}</button>
    </form>
  );
}
