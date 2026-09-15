"use client";

import { Eye, EyeOff } from "lucide-react";
import { ReactNode, useState } from "react";

type Props = {
  name: string;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
  maxLength?: number;
  required?: boolean;
  value?: string;
  onChange?: (value: string) => void;
  className?: string;
  buttonClassName?: string;
  wrapperClassName?: string;
  placeholder?: string;
  leadingIcon?: ReactNode;
  leadingIconClassName?: string;
};

export default function PasswordInput({
  name,
  autoComplete,
  minLength,
  maxLength,
  required = true,
  value,
  onChange,
  className,
  buttonClassName,
  wrapperClassName,
  placeholder,
  leadingIcon,
  leadingIconClassName,
}: Props) {
  const [visible, setVisible] = useState(false);

  return (
    <span className={wrapperClassName}>
      {leadingIcon ? <span className={leadingIconClassName}>{leadingIcon}</span> : null}
      <input
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        minLength={minLength}
        maxLength={maxLength}
        required={required}
        value={value}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        className={className}
        placeholder={placeholder}
      />
      <button
        type="button"
        className={buttonClassName}
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff size={18} strokeWidth={1.9} /> : <Eye size={18} strokeWidth={1.9} />}
      </button>
    </span>
  );
}
