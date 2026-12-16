import React from "react";
import clsx from "clsx";
import { Pause, Play } from "lucide-react";

interface MediaPlaybackButtonProps {
  isPlaying: boolean;
  onToggle: () => void;
  pauseAriaLabel: string;
  playAriaLabel: string;
  pauseText: string;
  playText: string;
  hideTextOnMobile?: boolean;
  className?: string;
}

/** Frosted translucent play/pause toggle pill used on ambient homepage video sections. */
export const MediaPlaybackButton: React.FC<MediaPlaybackButtonProps> = ({
  isPlaying,
  onToggle,
  pauseAriaLabel,
  playAriaLabel,
  pauseText,
  playText,
  hideTextOnMobile = false,
  className,
}) => (
  <button
    type="button"
    onClick={onToggle}
    aria-label={isPlaying ? pauseAriaLabel : playAriaLabel}
    aria-pressed={!isPlaying}
    className={clsx(
      "inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/65 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md hover:bg-slate-900/85 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400",
      className
    )}
  >
    {isPlaying ? (
      <>
        <Pause className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
        <span className={hideTextOnMobile ? "hidden sm:inline" : undefined}>{pauseText}</span>
      </>
    ) : (
      <>
        <Play className="h-3.5 w-3.5 text-brand-400" aria-hidden="true" />
        <span className={hideTextOnMobile ? "hidden sm:inline" : undefined}>{playText}</span>
      </>
    )}
  </button>
);
