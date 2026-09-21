"use client";

import { type ClipboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ACTIVITY_OPTIONS,
  CHILDREN_OPTIONS,
  DATING_INTENTION_OPTIONS,
  DATING_PRIVACY_OPTIONS,
  DRINKING_OPTIONS,
  FAMILY_PLAN_OPTIONS,
  LANGUAGE_OPTIONS,
  MAX_PROFILE_INTERESTS,
  MIN_PROFILE_INTERESTS,
  ORIENTATION_OPTIONS,
  PET_OPTIONS,
  PROFILE_INTEREST_GROUPS,
  RELATIONSHIP_STYLE_OPTIONS,
  SMOKING_OPTIONS,
  zodiacFromDateOfBirth,
} from "@/lib/profile-attributes";
import { PROFILE_PROMPT_GROUPS } from "@/lib/profile-prompts";
import type { ProductSettings } from "@/lib/product-settings";
import {
  loadCities,
  loadCountries,
  loadStates,
  nearestCity,
  nearestState,
  normalizeSubdivisionCode,
  reverseGeocode,
  type LocationCity,
  type LocationCountry,
  type LocationState,
} from "@/lib/location-data";
import styles from "./onboarding.module.css";

type PromptAnswer = { promptKey: string; answer: string };

export type ProfileFormInitialData = {
  displayName: string;
  dateOfBirth: string;
  showZodiac: boolean;
  city: string;
  countryCode: string;
  regionCode: string;
  coords: { latitude: number; longitude: number } | null;
  minAge: number;
  maxAge: number;
  maxDistanceKm: number;
  datingIntentions: string[];
  relationshipStyles: string[];
  orientation: string;
  orientationCustom: string;
  showOrientation: boolean;
  interests: string[];
  prompts: PromptAnswer[];
  drinking: string;
  smoking: string;
  activityLevel: string;
  pets: string[];
  childrenStatus: string;
  familyPlans: string;
  languages: string[];
  customLanguage: string;
  datingPrivacy: string;
  bio: string;
};

type Props = {
  userId: string;
  initialName: string;
  initialData?: ProfileFormInitialData;
  productSettings: ProductSettings;
  phase: "basics" | "details";
};

type ChoiceProps = {
  options: ReadonlyArray<readonly [string, string]>;
  selected: string[];
  onToggle: (value: string) => void;
  single?: boolean;
};

function ChoiceCards({ options, selected, onToggle, single = false }: ChoiceProps) {
  return (
    <div className={styles.choiceGrid}>
      {options.map(([id, label]) => {
        const active = selected.includes(id);
        return (
          <button
            key={id}
            type="button"
            className={active ? styles.choiceActive : styles.choiceCard}
            onClick={() => onToggle(id)}
            aria-pressed={active}
          >
            <span>{label}</span><b aria-hidden="true">{active ? "✓" : single ? "○" : "+"}</b>
          </button>
        );
      })}
    </div>
  );
}

function birthdayParts(value: string) {
  const split = value.split("/").map((part) => part.replace(/\D/g, ""));
  if (split.length >= 3) {
    return {
      month: (split[0] || "").slice(0, 2),
      day: (split[1] || "").slice(0, 2),
      year: (split[2] || "").slice(0, 4),
    };
  }
  const digits = value.replace(/\D/g, "").slice(0, 8);
  return { month: digits.slice(0, 2), day: digits.slice(2, 4), year: digits.slice(4, 8) };
}

function composeBirthday(month: string, day: string, year: string) {
  return `${month} / ${day} / ${year}`;
}

function birthdayToIso(value: string) {
  const digits = value.replace(/\D/g, "");
  if (digits.length !== 8) return null;
  const month = Number(digits.slice(0, 2));
  const day = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  const candidate = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || candidate.getUTCFullYear() !== year || candidate.getUTCMonth() !== month - 1 || candidate.getUTCDate() !== day) return null;
  return `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}`;
}

function isoToBirthday(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[2]} / ${match[3]} / ${match[1]}` : "";
}

const EMPTY_DATA: ProfileFormInitialData = {
  displayName: "", dateOfBirth: "", showZodiac: true, city: "", countryCode: "", regionCode: "", coords: null,
  minAge: 24, maxAge: 45, maxDistanceKm: 50, datingIntentions: [], relationshipStyles: [],
  orientation: "", orientationCustom: "", showOrientation: false, interests: [],
  prompts: [{ promptKey: "ideal_first_date", answer: "" }, { promptKey: "perfect_sunday", answer: "" }],
  drinking: "", smoking: "", activityLevel: "", pets: [], childrenStatus: "", familyPlans: "",
  languages: [], customLanguage: "", datingPrivacy: "", bio: "",
};

export default function ProfileForm({ userId, initialName, initialData, productSettings, phase }: Props) {
  const router = useRouter();
  const draftKey = `tunu:onboarding-draft-v2:${userId}`;
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<ProfileFormInitialData>({
    ...EMPTY_DATA,
    minAge: productSettings.onboardingDefaultMinAge,
    maxAge: productSettings.onboardingDefaultMaxAge,
    maxDistanceKm: productSettings.onboardingDefaultDistanceKm,
    displayName: initialName,
    ...initialData,
  });
  const [birthdayInput, setBirthdayInput] = useState(isoToBirthday(initialData?.dateOfBirth || "") || composeBirthday("", "", ""));
  const monthRef = useRef<HTMLInputElement>(null);
  const dayRef = useRef<HTMLInputElement>(null);
  const yearRef = useRef<HTMLInputElement>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [locating, setLocating] = useState(false);
  const [countries, setCountries] = useState<LocationCountry[]>([]);
  const [states, setStates] = useState<LocationState[]>([]);
  const [cities, setCities] = useState<LocationCity[]>([]);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationDataError, setLocationDataError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const totalSteps = phase === "basics" ? 2 : 10;
  const minimumInterests = Math.max(MIN_PROFILE_INTERESTS, productSettings.onboardingMinInterests);
  const maximumInterests = Math.min(MAX_PROFILE_INTERESTS, productSettings.onboardingMaxInterests);
  const progress = phase === "basics"
    ? Math.round(((step + 1) / 2) * 16)
    : 24 + Math.round(((step + 1) / totalSteps) * 76);
  const enteredDob = birthdayToIso(birthdayInput) || form.dateOfBirth;
  const zodiac = useMemo(() => zodiacFromDateOfBirth(enteredDob), [enteredDob]);
  const birthday = useMemo(() => birthdayParts(birthdayInput), [birthdayInput]);
  const finishing = loading && phase === "details" && step === totalSteps - 1;
  const maxInterestsPerCategory = 3;
  const countryGroups = useMemo(() => {
    const grouped = new Map<string, LocationCountry[]>();
    for (const country of countries) {
      const region = country.region || "Other";
      grouped.set(region, [...(grouped.get(region) || []), country]);
    }
    const priority = ["Africa", "Americas", "Asia", "Europe", "Oceania", "Polar", "Other"];
    return [...grouped.entries()].sort(([a], [b]) => {
      const ai = priority.indexOf(a);
      const bi = priority.indexOf(b);
      if (ai >= 0 || bi >= 0) return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
      return a.localeCompare(b);
    });
  }, [countries]);


  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw) as { phase?: string; step?: number; birthdayInput?: string; form?: Partial<ProfileFormInitialData> };
      if (draft.form) setForm((current) => ({ ...current, ...draft.form }));
      if (typeof draft.birthdayInput === "string") setBirthdayInput(draft.birthdayInput);
      if (draft.phase === phase && Number.isInteger(draft.step)) setStep(Math.min(totalSteps - 1, Math.max(0, Number(draft.step))));
    } catch {
      window.localStorage.removeItem(draftKey);
    } finally {
      setDraftReady(true);
    }
  }, [draftKey, phase, totalSteps]);

  useEffect(() => {
    if (!draftReady) return;
    try { window.localStorage.setItem(draftKey, JSON.stringify({ phase, step, birthdayInput, form })); } catch {}
  }, [birthdayInput, draftKey, draftReady, form, phase, step]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [phase, step]);

  useEffect(() => {
    if (phase !== "details" || step !== 3 || countries.length) return;
    setLocationLoading(true);
    setLocationDataError("");
    void loadCountries()
      .then(setCountries)
      .catch(() => setLocationDataError("We couldn’t load the location list. Check your connection and try again."))
      .finally(() => setLocationLoading(false));
  }, [countries.length, phase, step]);

  useEffect(() => {
    if (phase !== "details" || step !== 3 || !form.countryCode) {
      setStates([]);
      setCities([]);
      return;
    }
    let cancelled = false;
    setLocationLoading(true);
    setLocationDataError("");
    void loadStates(form.countryCode)
      .then((rows) => {
        if (cancelled) return;
        setStates(rows);
        if (form.regionCode && !rows.some((row) => row.iso2 === form.regionCode)) {
          update("regionCode", "");
          update("city", "");
        }
      })
      .catch(() => {
        if (!cancelled) setLocationDataError("We couldn’t load regions for that country.");
      })
      .finally(() => {
        if (!cancelled) setLocationLoading(false);
      });
    return () => { cancelled = true; };
  }, [form.countryCode, phase, step]);

  useEffect(() => {
    if (phase !== "details" || step !== 3 || !form.countryCode || !form.regionCode) {
      setCities([]);
      return;
    }
    let cancelled = false;
    setLocationLoading(true);
    setLocationDataError("");
    void loadCities(form.countryCode, form.regionCode)
      .then((rows) => {
        if (cancelled) return;
        setCities(rows);
        if (form.city && !rows.some((row) => row.name === form.city)) update("city", "");
      })
      .catch(() => {
        if (!cancelled) setLocationDataError("We couldn’t load cities for that region.");
      })
      .finally(() => {
        if (!cancelled) setLocationLoading(false);
      });
    return () => { cancelled = true; };
  }, [form.countryCode, form.regionCode, phase, step]);

  function update<K extends keyof ProfileFormInitialData>(key: K, value: ProfileFormInitialData[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  }

  function toggle(key: "datingIntentions" | "relationshipStyles" | "pets" | "languages", value: string, max = 20) {
    const current = form[key];
    update(key, current.includes(value) ? current.filter((item) => item !== value) : current.length < max ? [...current, value] : current);
  }

  function toggleInterest(value: string) {
    const selected = form.interests.includes(value);
    if (selected) {
      update("interests", form.interests.filter((item) => item !== value));
      return;
    }

    const group = PROFILE_INTEREST_GROUPS.find(([, options]) => options.some(([id]) => id === value));
    const groupIds = new Set(group?.[1].map(([id]) => id) || []);
    const groupCount = form.interests.filter((item) => groupIds.has(item)).length;

    if (groupCount >= maxInterestsPerCategory) {
      setError(`Choose up to ${maxInterestsPerCategory} from each category. You can keep exploring the others.`);
      return;
    }
    if (form.interests.length >= maximumInterests) {
      setError(`You’ve reached ${maximumInterests} interests. Remove one to choose something else.`);
      return;
    }

    update("interests", [...form.interests, value]);
  }

  function select(key: "orientation" | "drinking" | "smoking" | "activityLevel" | "childrenStatus" | "familyPlans" | "datingPrivacy", value: string) {
    update(key, value);
  }

  function setBirthdayPart(part: "month" | "day" | "year", rawValue: string) {
    const maxLength = part === "year" ? 4 : 2;
    const value = rawValue.replace(/\D/g, "").slice(0, maxLength);
    const next = { ...birthday, [part]: value };
    setBirthdayInput(composeBirthday(next.month, next.day, next.year));
    setError("");
    if (part === "month" && value.length === 2) dayRef.current?.focus();
    if (part === "day" && value.length === 2) yearRef.current?.focus();
  }

  function pasteBirthday(event: ClipboardEvent<HTMLInputElement>) {
    const digits = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 8);
    if (digits.length !== 8) return;
    event.preventDefault();
    setBirthdayInput(composeBirthday(digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)));
    setError("");
    yearRef.current?.focus();
  }

  async function resolveDeviceLocation(latitude: number, longitude: number) {
    const detected = await reverseGeocode(latitude, longitude);
    const countryCode = detected.countryCode?.toUpperCase();
    if (!countryCode) throw new Error("Country was not detected.");

    const nextStates = await loadStates(countryCode);
    const subdivisionCode = normalizeSubdivisionCode(detected.principalSubdivisionCode || "");
    const subdivisionName = detected.principalSubdivision?.trim().toLowerCase();
    const matchedState = nextStates.find((state) =>
      state.iso2.toUpperCase() === subdivisionCode ||
      Boolean(subdivisionName && state.name.trim().toLowerCase() === subdivisionName)
    ) || nearestState(nextStates, latitude, longitude);

    if (!matchedState) throw new Error("Region was not detected.");

    const nextCities = await loadCities(countryCode, matchedState.iso2);
    if (!nextCities.length) throw new Error("Cities were not available for the detected region.");

    const requestedCity = (detected.city || detected.locality || "").trim().toLowerCase();
    const matchedCity = nextCities.find((city) => city.name.trim().toLowerCase() === requestedCity)
      || nearestCity(nextCities, latitude, longitude);
    if (!matchedCity) throw new Error("City was not detected.");

    if (!countries.length) {
      try { setCountries(await loadCountries()); } catch {}
    }
    setStates(nextStates);
    setCities(nextCities);
    setForm((current) => ({
      ...current,
      countryCode,
      regionCode: matchedState.iso2,
      city: matchedCity.name,
      coords: { latitude, longitude },
    }));
    setError("");
    setLocationDataError("");
  }

  function useDeviceLocation() {
    if (!navigator.geolocation) {
      setError("Location sharing is not available in this browser. Choose your location below.");
      return;
    }
    setLocating(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        void resolveDeviceLocation(position.coords.latitude, position.coords.longitude)
          .catch(() => setError("We found your GPS position but couldn’t match it to a city. Choose your location below."))
          .finally(() => setLocating(false));
      },
      () => {
        setError("Location permission wasn’t available. Choose your country, region and city below.");
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  function validate() {
    if (phase === "basics") {
      if (step === 0 && (form.displayName.trim().length < 2 || form.displayName.trim().length > 40)) return "Use a name between 2 and 40 characters.";
      if (step === 1 && !birthdayToIso(birthdayInput)) return "Enter a valid date using month, day, then year.";
      return "";
    }
    if (step === 0 && !form.datingIntentions.length) return "Choose at least one dating intention.";
    if (step === 1 && !form.relationshipStyles.length) return "Choose at least one relationship style.";
    if (step === 2 && !form.orientation) return "Choose how you describe yourself.";
    if (step === 2 && form.orientation === "self_describe" && form.orientationCustom.trim().length < 2) return "Add your own description.";
    if (step === 3 && (!form.countryCode || !form.regionCode || !form.city.trim())) return "Choose your country, region and city.";
    if (step === 3 && (form.minAge < 18 || form.maxAge < form.minAge || form.maxAge > 99)) return "Check your preferred age range.";
    if (step === 4 && (form.interests.length < minimumInterests || form.interests.length > maximumInterests)) return `Choose ${minimumInterests} to ${maximumInterests} interests.`;
    if (step === 5 && (form.prompts.length !== 2 || form.prompts.some((prompt) => prompt.answer.trim().length < 2) || form.prompts[0].promptKey === form.prompts[1].promptKey)) return "Choose two different prompts and complete both answers.";
    if (step === 6 && (!form.drinking || !form.smoking || !form.activityLevel)) return "Complete all three lifestyle questions.";
    if (step === 7 && (!form.pets.length || !form.childrenStatus || !form.familyPlans)) return "Complete the pets and family questions.";
    if (step === 8 && (!form.languages.length || (form.languages.includes("other") && form.customLanguage.trim().length < 2))) return "Choose your languages and name the other language.";
    if (step === 9 && !form.datingPrivacy) return "Choose how you prefer to date.";
    if (step === 9 && form.bio.trim().length < 20) return "Write at least 20 characters about yourself.";
    return "";
  }

  async function next(showZodiacOverride?: boolean) {
    const issue = validate();
    if (issue) { setError(issue); return; }
    if (step < totalSteps - 1) { setStep((value) => value + 1); setError(""); return; }

    setLoading(true); setError("");
    const startedAt = Date.now();
    try {
      const payload = phase === "basics"
        ? {
            stage: "basics",
            displayName: form.displayName.trim(),
            dateOfBirth: birthdayToIso(birthdayInput),
            showZodiac: showZodiacOverride ?? form.showZodiac,
          }
        : {
            stage: "complete", ...form, bio: form.bio.trim(), city: form.city.trim(),
            latitude: form.coords?.latitude ?? null, longitude: form.coords?.longitude ?? null,
            orientationCustom: form.orientationCustom.trim(), customLanguage: form.customLanguage.trim(),
            prompts: form.prompts.map((prompt) => ({ promptKey: prompt.promptKey, answer: prompt.answer.trim() })),
          };
      const response = await fetch("/api/onboarding/profile", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) {
        setError(data.error || "We could not save your profile.");
        setLoading(false);
        return;
      }

      if (phase === "basics") {
        router.push("/onboarding/photos", { scroll: true });
        router.refresh();
        setLoading(false);
        return;
      }

      try { window.localStorage.removeItem(draftKey); } catch {}
      const remaining = 700 - (Date.now() - startedAt);
      if (remaining > 0) await new Promise((resolve) => window.setTimeout(resolve, remaining));
      router.replace("/app/meet", { scroll: true });
      router.refresh();
    } catch {
      setError("We couldn’t confirm your profile was saved. Check your connection and try again.");
      setLoading(false);
    }
  }

  function back() {
    setError("");
    if (step > 0) return setStep((value) => value - 1);
    if (phase === "details") router.push("/onboarding/photos", { scroll: true });
    else router.back();
  }

  function updatePrompt(index: number, patch: Partial<PromptAnswer>) {
    update("prompts", form.prompts.map((prompt, promptIndex) => promptIndex === index ? { ...prompt, ...patch } : prompt));
  }

  return (
    <div className={styles.flowShell}>
      <div className={styles.flowTopbar}>
        <button type="button" className={styles.iconBack} onClick={back} aria-label="Go back">←</button>
        <div className={styles.progressTrack} aria-label={`Step ${step + 1} of ${totalSteps}`}><span style={{ width: `${progress}%` }} /></div>
        <div className={styles.topSpacer} />
      </div>

      <div className={styles.flowBody}>
        {phase === "basics" && step === 0 ? <section className={styles.stepScreen}><h1>What should we call you?</h1><input className={styles.bigInput} value={form.displayName} onChange={(event) => update("displayName", event.target.value)} maxLength={40} autoFocus /><p className={styles.helper}>This is how it&apos;ll appear on your profile.</p></section> : null}

        {phase === "basics" && step === 1 ? (
          <section className={styles.stepScreen}>
            <h1>When&apos;s your birthday?</h1>
            <div className={styles.birthdayMask} aria-label="Birthday, month day year">
              <input ref={monthRef} inputMode="numeric" autoComplete="bday-month" aria-label="Birth month" placeholder="00" value={birthday.month} onChange={(event) => setBirthdayPart("month", event.target.value)} onPaste={pasteBirthday} maxLength={2} autoFocus />
              <span aria-hidden="true">/</span>
              <input ref={dayRef} inputMode="numeric" autoComplete="bday-day" aria-label="Birth day" placeholder="00" value={birthday.day} onChange={(event) => setBirthdayPart("day", event.target.value)} onPaste={pasteBirthday} maxLength={2} />
              <span aria-hidden="true">/</span>
              <input ref={yearRef} inputMode="numeric" autoComplete="bday-year" aria-label="Birth year" placeholder="0000" value={birthday.year} onChange={(event) => setBirthdayPart("year", event.target.value)} onPaste={pasteBirthday} maxLength={4} />
            </div>
            <p className={styles.helper}><strong>Month first, then day, then year.</strong><br />Your profile only shows your age.</p>
            {zodiac ? (
              <div className={styles.answerCard}>
                <strong>Your zodiac sign is {zodiac.label} {zodiac.symbol}</strong>
                <span>Show this on your profile?</span>
                <div>
                  <button type="button" className={styles.smallChoice} disabled={loading} onClick={() => { update("showZodiac", true); void next(true); }}>Yes</button>
                  <button type="button" className={styles.smallChoice} disabled={loading} onClick={() => { update("showZodiac", false); void next(false); }}>No</button>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        {phase === "details" && step === 0 ? <section className={styles.stepScreen}><h1>What are you looking for?</h1><p className={styles.lead}>Choose all that apply.</p><ChoiceCards options={DATING_INTENTION_OPTIONS.filter(([id]) => productSettings.onboardingIntentionIds.includes(id))} selected={form.datingIntentions} onToggle={(value) => toggle("datingIntentions", value)} /></section> : null}

        {phase === "details" && step === 1 ? <section className={styles.stepScreen}><h1>What kind of relationship are you open to?</h1><p className={styles.lead}>Choose all that apply.</p><ChoiceCards options={RELATIONSHIP_STYLE_OPTIONS} selected={form.relationshipStyles} onToggle={(value) => toggle("relationshipStyles", value)} /></section> : null}

        {phase === "details" && step === 2 ? <section className={styles.stepScreen}><h1>How do you describe yourself?</h1><p className={styles.lead}>Choose one. You control whether this appears publicly.</p><ChoiceCards single options={ORIENTATION_OPTIONS} selected={form.orientation ? [form.orientation] : []} onToggle={(value) => select("orientation", value)} />{form.orientation === "self_describe" ? <input className={styles.bigInput} value={form.orientationCustom} onChange={(event) => update("orientationCustom", event.target.value)} maxLength={60} placeholder="Your words" /> : null}{form.orientation && form.orientation !== "prefer_not_say" ? <label className={styles.inlineToggle}><input type="checkbox" checked={form.showOrientation} onChange={(event) => update("showOrientation", event.target.checked)} /><span>Show this on my profile</span></label> : null}</section> : null}

        {phase === "details" && step === 3 ? (
          <section className={styles.stepScreen}>
            <h1>Where should TUNU look?</h1>
            <p className={styles.lead}>Choose your location from the list so distance and matching stay accurate. Your exact location is never shown.</p>

            <div className={styles.locationFields}>
              <label>
                <span>Country</span>
                <select
                  className={styles.bigSelect}
                  value={form.countryCode}
                  disabled={locationLoading && !countries.length}
                  onChange={(event) => {
                    update("countryCode", event.target.value);
                    update("regionCode", "");
                    update("city", "");
                    update("coords", null);
                  }}
                >
                  <option value="">{locationLoading && !countries.length ? "Loading countries…" : "Choose country"}</option>
                  {countryGroups.map(([region, regionCountries]) => (
                    <optgroup label={region} key={region}>
                      {regionCountries.map((country) => <option value={country.iso2} key={country.iso2}>{country.emoji ? country.emoji + " " : ""}{country.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>

              <label>
                <span>State / region</span>
                <select
                  className={styles.bigSelect}
                  value={form.regionCode}
                  disabled={!form.countryCode || locationLoading || !states.length}
                  onChange={(event) => {
                    update("regionCode", event.target.value);
                    update("city", "");
                    update("coords", null);
                  }}
                >
                  <option value="">{!form.countryCode ? "Choose country first" : locationLoading ? "Loading regions…" : states.length ? "Choose state / region" : "No regions available"}</option>
                  {states.map((state) => <option value={state.iso2} key={state.iso2}>{state.name}</option>)}
                </select>
              </label>

              <label>
                <span>City</span>
                <select
                  className={styles.bigSelect}
                  value={form.city}
                  disabled={!form.regionCode || locationLoading || !cities.length}
                  onChange={(event) => {
                    const selected = cities.find((city) => city.name === event.target.value);
                    update("city", event.target.value);
                    update("coords", selected ? { latitude: Number(selected.latitude), longitude: Number(selected.longitude) } : null);
                  }}
                >
                  <option value="">{!form.regionCode ? "Choose region first" : locationLoading ? "Loading cities…" : cities.length ? "Choose city" : "No cities available"}</option>
                  {cities.map((city) => <option value={city.name} key={city.name + "-" + city.latitude + "-" + city.longitude}>{city.name}</option>)}
                </select>
              </label>
            </div>

            <button type="button" className={styles.locationButton} onClick={useDeviceLocation} disabled={locating}>
              {locating ? "Finding your city…" : form.coords && form.countryCode && form.regionCode && form.city ? "Location added · " + form.city + " ✓" : "Use my location"}
            </button>
            {locationDataError ? <p className={styles.locationError}>{locationDataError}</p> : null}

            <div className={styles.sliderHeader}><strong>Maximum distance</strong><span>{form.maxDistanceKm} km</span></div>
            <input className={styles.range} type="range" min="5" max="250" step="5" value={form.maxDistanceKm} onChange={(event) => update("maxDistanceKm", Number(event.target.value))} />
            <div className={styles.ageGrid}>
              <label><span>Minimum age</span><input type="number" min="18" max="99" value={form.minAge} onChange={(event) => update("minAge", Number(event.target.value))} /></label>
              <label><span>Maximum age</span><input type="number" min="18" max="99" value={form.maxAge} onChange={(event) => update("maxAge", Number(event.target.value))} /></label>
            </div>
          </section>
        ) : null}

        {phase === "details" && step === 4 ? (
          <section className={styles.stepScreen}>
            <h1>Pick at least {minimumInterests} things you&apos;re into.</h1>
            <p className={styles.lead}>{form.interests.length} of {maximumInterests} selected · up to {maxInterestsPerCategory} from any one category. Skip any category that isn&apos;t you.</p>
            <div className={styles.interestSections}>
              {PROFILE_INTEREST_GROUPS.map(([group, options]) => {
                const visible = options.filter(([id]) => productSettings.onboardingInterestIds.includes(id));
                const visibleIds = new Set(visible.map(([id]) => id));
                const groupCount = form.interests.filter((id) => visibleIds.has(id)).length;
                return visible.length ? (
                  <div key={group}>
                    <div className={styles.interestHeading}><h2>{group}</h2><span>{groupCount}/{maxInterestsPerCategory}</span></div>
                    <div className={styles.chips}>
                      {visible.map(([id, label]) => {
                        const selected = form.interests.includes(id);
                        const blockedByGroup = !selected && groupCount >= maxInterestsPerCategory;
                        const blockedByTotal = !selected && form.interests.length >= maximumInterests;
                        return <button key={id} type="button" className={selected ? styles.chipActive : styles.chip} onClick={() => toggleInterest(id)} disabled={blockedByGroup || blockedByTotal} aria-pressed={selected}>{selected ? "✓ " : ""}{label}</button>;
                      })}
                    </div>
                  </div>
                ) : null;
              })}
            </div>
          </section>
        ) : null}

        {phase === "details" && step === 5 ? <section className={styles.stepScreen}><h1>Give them something to ask about.</h1><p className={styles.lead}>Choose and answer 2 prompts.</p><div className={styles.promptStack}>{form.prompts.map((prompt, index) => <label className={styles.storyCard} key={index}><select value={prompt.promptKey} onChange={(event) => updatePrompt(index, { promptKey: event.target.value })}>{PROFILE_PROMPT_GROUPS.map(([group, prompts]) => <optgroup label={group} key={group}>{prompts.map(([key, label]) => <option value={key} key={key}>{label}</option>)}</optgroup>)}</select><textarea value={prompt.answer} onChange={(event) => updatePrompt(index, { answer: event.target.value })} maxLength={180} rows={3} placeholder="Your answer" /><small>{prompt.answer.length}/180</small></label>)}</div></section> : null}

        {phase === "details" && step === 6 ? <section className={styles.stepScreen}><h1>A little about your lifestyle.</h1><div className={styles.questionBlock}><h2>Do you drink?</h2><p>Choose one.</p><ChoiceCards single options={DRINKING_OPTIONS} selected={form.drinking ? [form.drinking] : []} onToggle={(value) => select("drinking", value)} /></div><div className={styles.questionBlock}><h2>Do you smoke?</h2><p>Choose one.</p><ChoiceCards single options={SMOKING_OPTIONS} selected={form.smoking ? [form.smoking] : []} onToggle={(value) => select("smoking", value)} /></div><div className={styles.questionBlock}><h2>How active are you?</h2><p>Choose one.</p><ChoiceCards single options={ACTIVITY_OPTIONS} selected={form.activityLevel ? [form.activityLevel] : []} onToggle={(value) => select("activityLevel", value)} /></div></section> : null}

        {phase === "details" && step === 7 ? <section className={styles.stepScreen}><h1>Pets and family.</h1><div className={styles.questionBlock}><h2>What about pets?</h2><p>Choose all that apply.</p><ChoiceCards options={PET_OPTIONS} selected={form.pets} onToggle={(value) => toggle("pets", value)} /></div><div className={styles.questionBlock}><h2>Do you have children?</h2><p>Choose one.</p><ChoiceCards single options={CHILDREN_OPTIONS} selected={form.childrenStatus ? [form.childrenStatus] : []} onToggle={(value) => select("childrenStatus", value)} /></div><div className={styles.questionBlock}><h2>How do you feel about having children?</h2><p>Choose one.</p><ChoiceCards single options={FAMILY_PLAN_OPTIONS} selected={form.familyPlans ? [form.familyPlans] : []} onToggle={(value) => select("familyPlans", value)} /></div></section> : null}

        {phase === "details" && step === 8 ? <section className={styles.stepScreen}><h1>Which languages do you speak?</h1><p className={styles.lead}>Choose all that apply.</p><ChoiceCards options={LANGUAGE_OPTIONS} selected={form.languages} onToggle={(value) => toggle("languages", value)} />{form.languages.includes("other") ? <input className={styles.bigInput} value={form.customLanguage} onChange={(event) => update("customLanguage", event.target.value)} maxLength={60} placeholder="Add another language" /> : null}</section> : null}

        {phase === "details" && step === 9 ? <section className={styles.stepScreen}><h1>Finish your profile.</h1><div className={styles.questionBlock}><h2>How do you prefer to date?</h2><p>This is sensitive and won&apos;t be shown publicly.</p><ChoiceCards single options={DATING_PRIVACY_OPTIONS} selected={form.datingPrivacy ? [form.datingPrivacy] : []} onToggle={(value) => select("datingPrivacy", value)} /></div><label className={styles.storyCard}><span>About me</span><textarea value={form.bio} onChange={(event) => update("bio", event.target.value)} maxLength={500} rows={5} placeholder="Share a specific detail someone can ask about…" /><small>{form.bio.length}/500</small></label><div className={styles.tipCard}>Your identity visibility can be changed later. Dating privacy is stored separately and is not displayed on your profile.</div></section> : null}

        {error ? <p className={styles.flowError}>{error}</p> : null}
      </div>

      {!(phase === "basics" && step === 1 && zodiac) ? (
        <div className={styles.bottomBar}>
          <button type="button" className={styles.nextButton} onClick={() => void next()} disabled={loading}>
            {loading ? "Saving…" : phase === "details" && step === totalSteps - 1 ? "Finish profile" : "Next"}
          </button>
        </div>
      ) : null}

      {finishing ? (
        <div className={styles.setupOverlay} role="status" aria-live="polite">
          <div className={styles.setupSpinner} aria-hidden="true" />
          <h2>We’re setting up your profile…</h2>
          <p>Almost there.</p>
        </div>
      ) : null}
    </div>
  );
}
