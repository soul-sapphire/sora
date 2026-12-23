"use client";

import React from "react";
import { CREST_DESIGNS } from "@/lib/utils/avatars";
import type { AvatarType } from "@/lib/types/sora";

interface AvatarBadgeProps {
  avatarType: AvatarType;
  avatarValue: string;
  accentColor: string;
  size?: "xs" | "sm" | "md" | "lg";
  online?: boolean;
}

const SIZE_MAP = {
  xs: "h-6 w-6 text-xs",
  sm: "h-8 w-8 text-sm",
  md: "h-10 w-10 text-base",
  lg: "h-14 w-14 text-2xl",
};

export function AvatarBadge({
  avatarType,
  avatarValue,
  accentColor,
  size = "md",
  online,
}: AvatarBadgeProps) {
  const sizeClass = SIZE_MAP[size];
  const crest =
    avatarType === "crest"
      ? CREST_DESIGNS.find((c) => c.id === avatarValue) ?? CREST_DESIGNS[0]!
      : null;

  return (
    <div className="relative inline-flex shrink-0">
      <div
        className={`${sizeClass} flex items-center justify-center overflow-hidden rounded-full bg-slate-900/80`}
        style={{
          boxShadow: `0 0 0 2px ${accentColor}`,
        }}
      >
        {avatarType === "upload" && avatarValue.startsWith("data:image/") ? (
          <img
            src={avatarValue}
            alt="User avatar"
            className="h-full w-full object-cover"
          />
        ) : avatarType === "preset" ? (
          <span aria-hidden="true">{avatarValue}</span>
        ) : (
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke={accentColor}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-[60%] w-[60%]"
          >
            {crest?.paths.map((d, idx) => (
              <path key={idx} d={d} />
            ))}
          </svg>
        )}
      </div>
      {online !== undefined && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[var(--sora-bg)] ${
            online ? "bg-emerald-400" : "bg-slate-500"
          }`}
        />
      )}
    </div>
  );
}
