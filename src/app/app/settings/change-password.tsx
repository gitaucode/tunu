"use client";

import { FormEvent, useMemo, useState } from "react";
import { authClient } from "@/lib/auth-client";
import PasswordInput from "@/components/password-input";
import { checkPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy";
import authStyles from "../../auth.module.css";
import styles from "./settings.module.css";

export default function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const passwordCheck = useMemo(() => checkPassword(newPassword), [newPassword]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setError("");
    setSuccess(false);

    if (!passwordCheck.valid) {
      setError(passwordCheck.message || "Choose a stronger password.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    if (currentPassword === newPassword) {
      setError("Choose a new password that is different from your current password.");
      return;
    }

    setLoading(true);
    let result: Awaited<ReturnType<typeof authClient.changePassword>>;
    try {
      result = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
    } catch {
      setError("We couldn’t connect to TUNU. Check your connection and try again.");
      return;
    } finally {
      setLoading(false);
    }

    if (result.error) {
      const status = Number(result.error.status || 0);
      setError(status === 429 ? "Too many attempts. Wait a moment and try again." : result.error.message || "We could not change your password.");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setSuccess(true);
  }

  return (
    <form className={styles.passwordForm} onSubmit={submit}>
      <label>
        <span>Current password</span>
        <PasswordInput
          name="currentPassword"
          autoComplete="current-password"
          value={currentPassword}
          onChange={setCurrentPassword}
          wrapperClassName={authStyles.passwordWrap}
          buttonClassName={authStyles.visibilityButton}
        />
      </label>
      <label>
        <span>New password</span>
        <PasswordInput
          name="newPassword"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          value={newPassword}
          onChange={setNewPassword}
          wrapperClassName={authStyles.passwordWrap}
          buttonClassName={authStyles.visibilityButton}
        />
      </label>
      {newPassword ? (
        <div className={styles.passwordChecks} aria-live="polite">
          <span className={passwordCheck.checks.length ? styles.checkDone : undefined}>{PASSWORD_MIN_LENGTH}+ characters</span>
          <span className={passwordCheck.checks.uppercase ? styles.checkDone : undefined}>Uppercase letter</span>
          <span className={passwordCheck.checks.lowercase ? styles.checkDone : undefined}>Lowercase letter</span>
          <span className={passwordCheck.checks.number ? styles.checkDone : undefined}>Number</span>
        </div>
      ) : null}
      <label>
        <span>Confirm new password</span>
        <PasswordInput
          name="confirmPassword"
          autoComplete="new-password"
          minLength={PASSWORD_MIN_LENGTH}
          maxLength={PASSWORD_MAX_LENGTH}
          value={confirmPassword}
          onChange={setConfirmPassword}
          wrapperClassName={authStyles.passwordWrap}
          buttonClassName={authStyles.visibilityButton}
        />
      </label>
      {error ? <p className={styles.formError}>{error}</p> : null}
      {success ? <p className={styles.formSuccess}>Password changed. Your other sessions have been signed out.</p> : null}
      <button type="submit" className={styles.signOut} disabled={loading || !currentPassword || !newPassword || !confirmPassword}>{loading ? "Updating…" : "Change password"}</button>
    </form>
  );
}
