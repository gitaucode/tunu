import type { CSSProperties } from "react";

export default function BrandWordmark({
  className = "",
  width = 136,
}: {
  className?: string;
  width?: number;
}) {
  const style = {
    "--tunu-wordmark-width": `${width}px`,
    "--tunu-wordmark-text-size": `${Math.max(24, Math.round(width * 0.28))}px`,
  } as CSSProperties;

  return (
    <span className={`tunu-brand-wordmark ${className}`.trim()} style={style} aria-label="TUNU">
      <img src="/api/brand/wordmark" alt="" aria-hidden="true" />
      <span className="tunu-brand-wordmark-text" aria-hidden="true">TUNU</span>
    </span>
  );
}
