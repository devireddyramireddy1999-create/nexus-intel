import { Loader2, Pause, Play, SkipForward, Square, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { SPEECH_RATES, type BriefingSpeech } from "@/services/briefingSpeech";

type BriefAudioPlayerProps = {
  speech: BriefingSpeech;
};

/** Team-radio style player: reads the generated brief aloud, section by section. */
export function BriefAudioPlayer({ speech }: BriefAudioPlayerProps) {
  if (!speech.available) return null;

  const { status } = speech;
  const playing = status === "playing";
  const loading = status === "loading";
  const paused = status === "paused";
  const segment = speech.segments[speech.currentSegment];
  const nextRate = SPEECH_RATES[(SPEECH_RATES.indexOf(speech.rate as (typeof SPEECH_RATES)[number]) + 1) % SPEECH_RATES.length];
  const naturalVoices = speech.voices.filter((voice) => voice.engine === "natural");
  const deviceVoices = speech.voices.filter((voice) => voice.engine === "device");

  const statusLine = loading
    ? `Preparing ${segment?.title ?? "the brief"}…`
    : playing
      ? segment?.title
      : paused
        ? `Paused · ${segment?.title ?? "Brief"}`
        : speech.started
          ? segment?.title
          : "Listen to the brief";

  return (
    <section aria-label="Listen to the brief" className="glass-card flex min-w-0 flex-col gap-3 p-3 sm:p-4">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={speech.play}
            disabled={playing || loading}
            aria-label={paused ? "Resume reading" : "Play the brief"}
            className="flex h-11 items-center gap-2 bg-primary px-4 font-display text-sm font-bold text-white transition-colors hover:bg-[#ee1427] disabled:bg-nexus-raised disabled:text-muted-foreground [clip-path:polygon(0_0,100%_0,100%_70%,calc(100%-10px)_100%,0_100%)]"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />}
            {paused ? "Resume" : "Play"}
          </button>
          <button
            type="button"
            onClick={speech.pause}
            disabled={!playing && !loading}
            aria-label="Pause reading"
            className="flex h-11 items-center gap-2 border border-nexus-line px-4 font-display text-sm font-bold text-white transition-colors hover:border-primary/60 disabled:text-muted-foreground disabled:opacity-50"
          >
            <Pause className="size-4" />
            Pause
          </button>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <Waveform active={playing} />
            <p className="truncate font-display text-base font-semibold text-white" aria-live="polite">
              {statusLine}
            </p>
          </div>
          <SegmentTrack speech={speech} />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <IconButton label="Skip to next section" onClick={() => speech.skipSegment(1)} disabled={!speech.started}>
            <SkipForward className="size-4" />
          </IconButton>
          <IconButton label="Stop and go back to the start" onClick={speech.stop} disabled={!speech.started}>
            <Square className="size-3.5" />
          </IconButton>
          <button
            type="button"
            onClick={() => speech.setRate(nextRate)}
            aria-label={`Reading speed ${speech.rate}×. Change to ${nextRate}×`}
            className="h-9 min-w-[3.25rem] border border-nexus-line px-2 font-display text-sm font-bold italic text-white tabular transition-colors hover:border-primary/60"
          >
            {speech.rate}×
          </button>
          <label className="flex min-w-0 items-center gap-1.5">
            <span className="sr-only">Voice</span>
            <Volume2 className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
            <select
              value={speech.selectedVoiceId}
              onChange={(event) => speech.setVoice(event.target.value)}
              className="h-9 w-[8.5rem] truncate border border-nexus-line bg-[#090c11] px-2 text-sm text-foreground outline-none focus-visible:border-primary sm:w-[10rem]"
            >
              <optgroup label="Natural voices (OpenAI)">
                {naturalVoices.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.label}
                  </option>
                ))}
              </optgroup>
              {deviceVoices.length ? (
                <optgroup label="Device voices (free)">
                  {deviceVoices.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.label}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </label>
        </div>
      </div>

      {speech.notice ? <p className="text-xs leading-5 text-nexus-ember">{speech.notice}</p> : null}
    </section>
  );
}

/** One bar per spoken section, like sector bars on a timing screen: done, current, to come. */
function SegmentTrack({ speech }: BriefAudioPlayerProps) {
  return (
    <div className="mt-2 flex h-1.5 min-w-0 gap-1" aria-hidden>
      {speech.segments.map((item, index) => {
        const done = speech.started && index < speech.currentSegment;
        const current = speech.started && index === speech.currentSegment;
        const width = done ? 100 : current ? Math.max(4, speech.segmentProgress * 100) : 0;
        return (
          <span
            key={`${item.title}-${index}`}
            className="relative overflow-hidden bg-nexus-line"
            style={{ flexGrow: Math.max(1, Math.round(item.text.length / 120)), flexBasis: 0 }}
          >
            <span
              className={cn(
                "absolute inset-y-0 left-0 transition-[width] duration-300 motion-reduce:transition-none",
                done ? "bg-white/70" : "bg-primary",
              )}
              style={{ width: `${width}%` }}
            />
          </span>
        );
      })}
    </div>
  );
}

function Waveform({ active }: { active: boolean }) {
  return (
    <span className="flex h-4 shrink-0 items-end gap-[2px]" aria-hidden>
      {[0.55, 1, 0.7, 0.9, 0.45].map((height, index) => (
        <span
          key={index}
          className={cn("w-[3px] origin-bottom bg-primary", active ? "nexus-radio-bar" : "opacity-50")}
          style={{ height: `${height * 100}%`, animationDelay: `${index * 0.12}s` }}
        />
      ))}
    </span>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-9 items-center justify-center border border-nexus-line text-muted-foreground transition-colors hover:border-primary/60 hover:text-white disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}
