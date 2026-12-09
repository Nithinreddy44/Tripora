import React from "react";

export type TriporaLogoVariant = "full" | "icon" | "mono";

export interface TriporaLogoProps {
  variant?: TriporaLogoVariant;
  size?: number;
  className?: string;
}

/**
 * Tripora brand mark and wordmark rendered with clean inline SVG paths.
 * Uses `currentColor` on the wordmark (and entire mark in `mono`) for light/dark theme support.
 */
export function TriporaLogo({
  variant = "full",
  size = 36,
  className = "",
}: TriporaLogoProps) {
  if (variant === "icon") {
    const width = Math.round((size * 64) / 76);
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 76"
        width={width}
        height={size}
        fill="none"
        role="img"
        aria-label="Tripora"
        className={className}
      >
        <path
          d="M32 4C17.64 4 6 15.64 6 30c0 17.5 21.5 38.2 24.7 41.2a2 2 0 0 0 2.6 0C36.5 68.2 58 47.5 58 30 58 15.64 46.36 4 32 4Z"
          fill="#2E3A8C"
        />
        <circle cx="32" cy="15.5" r="3" fill="#F59A23" />
        <rect x="30.5" y="19" width="3" height="2.5" rx="0.6" fill="#F59A23" />
        <path d="M27 22H37L38.5 26H25.5L27 22Z" fill="#F59A23" />
        <path d="M24.5 27.5H39.5L41.5 32H22.5L24.5 27.5Z" fill="#F59A23" />
        <path d="M21.5 33.5H42.5L44.5 38.5H19.5L21.5 33.5Z" fill="#F59A23" />
        <path d="M18.5 40H45.5L47.5 47H16.5L18.5 40Z" fill="#F59A23" />
        <path d="M28 47V42.5A4 4 0 0 1 36 42.5V47H28Z" fill="#2E3A8C" />
      </svg>
    );
  }

  const width = Math.round((size * 242) / 86);
  const isMono = variant === "mono";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 242 86"
      width={width}
      height={size}
      fill="none"
      role="img"
      aria-label="Tripora"
      className={className}
    >
      {isMono ? (
        <>
          <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M32 4C17.64 4 6 15.64 6 30c0 17.5 21.5 38.2 24.7 41.2a2 2 0 0 0 2.6 0C36.5 68.2 58 47.5 58 30 58 15.64 46.36 4 32 4ZM32 12.5A3 3 0 1 0 32 18.5A3 3 0 1 0 32 12.5ZM30.5 19H33.5V21.5H30.5V19ZM27 22H37L38.5 26H25.5L27 22ZM24.5 27.5H39.5L41.5 32H22.5L24.5 27.5ZM21.5 33.5H42.5L44.5 38.5H19.5L21.5 33.5ZM18.5 40H45.5L47.5 47H16.5L18.5 40Z"
            fill="currentColor"
          />
          <path d="M28 47V42.5A4 4 0 0 1 36 42.5V47H28Z" fill="currentColor" />
          <path
            d="M32 73C64 85 148 85 232 69"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="1 10"
          />
        </>
      ) : (
        <>
          <path
            d="M32 4C17.64 4 6 15.64 6 30c0 17.5 21.5 38.2 24.7 41.2a2 2 0 0 0 2.6 0C36.5 68.2 58 47.5 58 30 58 15.64 46.36 4 32 4Z"
            fill="#2E3A8C"
          />
          <circle cx="32" cy="15.5" r="3" fill="#F59A23" />
          <rect x="30.5" y="19" width="3" height="2.5" rx="0.6" fill="#F59A23" />
          <path d="M27 22H37L38.5 26H25.5L27 22Z" fill="#F59A23" />
          <path d="M24.5 27.5H39.5L41.5 32H22.5L24.5 27.5Z" fill="#F59A23" />
          <path d="M21.5 33.5H42.5L44.5 38.5H19.5L21.5 33.5Z" fill="#F59A23" />
          <path d="M18.5 40H45.5L47.5 47H16.5L18.5 40Z" fill="#F59A23" />
          <path d="M28 47V42.5A4 4 0 0 1 36 42.5V47H28Z" fill="#2E3A8C" />
          <path
            d="M32 73C64 85 148 85 232 69"
            stroke="#F59A23"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray="1 10"
          />
        </>
      )}
      <g fill="currentColor">
        <path d="M82 19V47C82 52 85 55 90 55H94V50H91C88.5 50 87.5 48.8 87.5 46.2V33H94V28H87.5V19H82Z" />
        <path d="M98 28H103.5V31.5C105 28.8 107.6 27.5 111 27.5V33C106.6 33 103.8 35.4 103.8 40V55H98V28Z" />
        <circle cx="117.5" cy="20.5" r="3.2" />
        <path d="M114.7 28H120.3V55H114.7V28Z" />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M126 28H131.5V31.2C133.4 28.6 136.5 27.2 140 27.2C147.2 27.2 152.2 33 152.2 41.5C152.2 50 147.2 55.8 140 55.8C136.5 55.8 133.5 54.4 131.6 51.8V65H126V28ZM139 32.4C134.4 32.4 131.4 36 131.4 41.5C131.4 47 134.4 50.6 139 50.6C143.6 50.6 146.5 47 146.5 41.5C146.5 36 143.6 32.4 139 32.4Z"
        />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M168.5 27.2C176.4 27.2 182.2 33.1 182.2 41.5C182.2 49.9 176.4 55.8 168.5 55.8C160.6 55.8 154.8 49.9 154.8 41.5C154.8 33.1 160.6 27.2 168.5 27.2ZM168.5 32.4C163.8 32.4 160.5 36.1 160.5 41.5C160.5 46.9 163.8 50.6 168.5 50.6C173.2 50.6 176.5 46.9 176.5 41.5C176.5 36.1 173.2 32.4 168.5 32.4Z"
        />
        <path d="M186.5 28H192V31.5C193.5 28.8 196.1 27.5 199.5 27.5V33C195.1 33 192.3 35.4 192.3 40V55H186.5V28Z" />
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M221.5 28H227V55H221.5V51.8C219.6 54.4 216.6 55.8 213.1 55.8C205.9 55.8 201 50 201 41.5C201 33 205.9 27.2 213.1 27.2C216.6 27.2 219.6 28.6 221.5 31.2V28ZM214.1 32.4C209.5 32.4 206.7 36 206.7 41.5C206.7 47 209.5 50.6 214.1 50.6C218.7 50.6 221.6 47 221.6 41.5C221.6 36 218.7 32.4 214.1 32.4Z"
        />
      </g>
    </svg>
  );
}
