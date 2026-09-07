import { useCallback, useEffect, useRef, useState } from "react";
import { useSambaAudio } from "./useSambaAudio";

/** Add your own short audience recordings here. Null uses quiet synthetic claps. */
export const AUDIENCE_AUDIO: {
  clapping: string | null;
  cheering: string | null;
} = { clapping: null, cheering: null };

type GigAudioOptions = {
  enabled: boolean;
  playing: boolean;
  tune: {
    id: string;
    audioSrc: string | null;
    durationSeconds: number;
  } | null;
  offsetSeconds: number;
  energy: number;
  reaction: "quiet" | "clapping" | "cheering" | null;
  cheeringEnabled: boolean;
};

type AudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type LoadedClip = {
  key: string;
  buffer: AudioBuffer | null;
  failed: boolean;
};

type ClipPlayback = {
  key: string;
  source: AudioBufferSourceNode;
  gain: GainNode;
  startedAt: number;
  offset: number;
};

const SEEK_TOLERANCE_SECONDS = 0.35;
const MAX_CLIP_BYTES = 12 * 1024 * 1024;
const finitePositive = (value: number) =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

async function loadBuffer(
  context: AudioContext,
  url: string,
  signal: AbortSignal,
): Promise<AudioBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Audio file could not be loaded");
  const declaredSize = Number(response.headers.get("content-length"));
  if (declaredSize > MAX_CLIP_BYTES)
    throw new Error("Audio excerpt is too large");
  const bytes = await response.arrayBuffer();
  if (signal.aborted || bytes.byteLength > MAX_CLIP_BYTES)
    throw new Error("Audio excerpt was cancelled or is too large");
  const buffer = await context.decodeAudioData(bytes);
  if (signal.aborted) throw new Error("Audio excerpt was cancelled");
  return buffer;
}

/**
 * The visual gig clock is authoritative. Real excerpts follow its tune-local
 * offset; missing/failed files use the explicitly labelled percussion preview.
 * Call unlockAudio in the same click handler that enables sound/takes the stage.
 */
export function useGigAudio(options: GigAudioOptions): {
  supported: boolean;
  status: "off" | "placeholder" | "loading" | "playing" | "error";
  unlockAudio: () => Promise<void>;
} {
  const {
    enabled,
    playing,
    tune,
    offsetSeconds,
    energy,
    reaction,
    cheeringEnabled,
  } = options;
  const contextRef = useRef<AudioContext | null>(null);
  const playbackRef = useRef<ClipPlayback | null>(null);
  const cacheRef = useRef(new Map<string, AudioBuffer>());
  const latestRef = useRef(options);
  latestRef.current = options;
  const [loaded, setLoaded] = useState<LoadedClip | null>(null);
  const [contextRunning, setContextRunning] = useState(false);
  const [contextFailed, setContextFailed] = useState(false);
  const audienceRef = useRef(new Set<AudioBufferSourceNode>());
  const audienceAbortRef = useRef<AbortController | null>(null);
  const audienceTimerRef = useRef<number | null>(null);
  const audienceLoadTimerRef = useRef<number | null>(null);
  const audienceGenerationRef = useRef(0);
  const lastReactionRef = useRef<GigAudioOptions["reaction"]>(null);

  const audioSrc = tune?.audioSrc ?? null;
  const tuneId = tune?.id ?? null;
  const key = `${tuneId ?? ""}:${audioSrc ?? ""}`;
  const duration = finitePositive(tune?.durationSeconds ?? 0);
  const offset = Math.min(duration, finitePositive(offsetSeconds));
  const clip = loaded?.key === key ? loaded : null;
  const usePreview = Boolean(tune && (!audioSrc || clip?.failed));
  const preview = useSambaAudio({
    enabled,
    playing: playing && usePreview && offset < duration,
    energy,
  });
  const supported = preview.supported;

  const ensureContext = useCallback(() => {
    if (contextRef.current) return contextRef.current;
    if (typeof window === "undefined") return null;
    const Constructor =
      window.AudioContext || (window as AudioWindow).webkitAudioContext;
    if (!Constructor) return null;
    try {
      const context = new Constructor();
      context.onstatechange = () =>
        setContextRunning(context.state === "running");
      contextRef.current = context;
      setContextRunning(context.state === "running");
      return context;
    } catch {
      setContextFailed(true);
      return null;
    }
  }, []);

  const unlockAudio = useCallback(async () => {
    // Invoke both resumes before the first await so user activation is retained.
    const previewUnlock = preview.unlockAudio();
    const context = ensureContext();
    try {
      if (context?.state === "suspended") await context.resume();
      setContextRunning(context?.state === "running");
      setContextFailed(!context || context.state !== "running");
    } catch {
      setContextFailed(true);
    }
    await previewUnlock;
  }, [ensureContext, preview.unlockAudio]);

  const stopClip = useCallback(() => {
    const current = playbackRef.current;
    if (!current) return;
    playbackRef.current = null;
    current.source.onended = null;
    try {
      current.source.stop();
    } catch {
      // Source may already have ended.
    }
    current.source.disconnect();
    current.gain.disconnect();
  }, []);

  const stopAudience = useCallback(() => {
    audienceGenerationRef.current += 1;
    audienceAbortRef.current?.abort();
    audienceAbortRef.current = null;
    if (audienceTimerRef.current !== null)
      window.clearTimeout(audienceTimerRef.current);
    if (audienceLoadTimerRef.current !== null)
      window.clearTimeout(audienceLoadTimerRef.current);
    audienceTimerRef.current = null;
    audienceLoadTimerRef.current = null;
    audienceRef.current.forEach((source) => {
      try {
        source.stop();
      } catch {
        // Source may already have ended.
      }
      source.disconnect();
    });
    audienceRef.current.clear();
  }, []);

  useEffect(() => {
    if (!enabled || !audioSrc || !supported) return;
    const context = ensureContext();
    if (!context) return;
    const cached = cacheRef.current.get(audioSrc);
    if (cached) {
      setLoaded({ key, buffer: cached, failed: false });
      return;
    }
    const controller = new AbortController();
    let cancelled = false;
    const timeout = window.setTimeout(() => controller.abort(), 7000);
    setLoaded({ key, buffer: null, failed: false });
    void loadBuffer(context, audioSrc, controller.signal)
      .then((buffer) => {
        if (cancelled) return;
        // A mounted gig has two or three excerpts; cap cache growth defensively.
        if (cacheRef.current.size >= 4) cacheRef.current.clear();
        cacheRef.current.set(audioSrc, buffer);
        setLoaded({ key, buffer, failed: false });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, buffer: null, failed: true });
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [enabled, audioSrc, key, supported, ensureContext]);

  useEffect(() => {
    const context = contextRef.current;
    const buffer = clip?.buffer;
    if (
      !enabled ||
      !playing ||
      !context ||
      !contextRunning ||
      !buffer ||
      clip.failed ||
      offset >= duration
    ) {
      stopClip();
      return;
    }
    const current = playbackRef.current;
    const actualOffset = current
      ? current.offset + context.currentTime - current.startedAt
      : -1;
    // Ordinary clock renders do not seek/restart the clip. Pauses, tune changes
    // and discontinuities get a new buffer source at the visual clock's offset.
    if (
      current?.key === key &&
      Math.abs(actualOffset - offset) < SEEK_TOLERANCE_SECONDS
    )
      return;
    stopClip();
    const remaining = Math.min(duration, buffer.duration) - offset;
    if (remaining <= 0) {
      setLoaded({ key, buffer: null, failed: true });
      return;
    }
    try {
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      gain.gain.value = 0.45;
      source.connect(gain).connect(context.destination);
      const playback = {
        key,
        source,
        gain,
        startedAt: context.currentTime,
        offset,
      };
      playbackRef.current = playback;
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if (
          playbackRef.current === playback &&
          buffer.duration + 0.1 < duration
        ) {
          playbackRef.current = null;
          setLoaded({ key, buffer: null, failed: true });
        }
      };
      source.start(context.currentTime, offset, remaining);
    } catch {
      stopClip();
      setLoaded({ key, buffer: null, failed: true });
    }
  }, [enabled, playing, key, offset, duration, clip, contextRunning, stopClip]);

  useEffect(() => {
    if (!enabled || playing) stopAudience();
  }, [enabled, playing, stopAudience]);

  useEffect(() => {
    // Consume the event even when muted: enabling sound on the result screen
    // must not replay applause. Reset to null before the next gig.
    if (reaction === lastReactionRef.current) return;
    lastReactionRef.current = reaction;
    stopAudience();
    if (!enabled || playing || !reaction || reaction === "quiet") return;
    const context = ensureContext();
    if (!context || context.state !== "running") return;
    const generation = audienceGenerationRef.current;
    const controller = new AbortController();
    audienceAbortRef.current = controller;
    const stillCurrent = () =>
      generation === audienceGenerationRef.current &&
      latestRef.current.enabled &&
      !latestRef.current.playing;
    const playAudience = (
      buffer: AudioBuffer,
      level: number,
      seconds: number,
      delay = 0,
    ) => {
      if (!stillCurrent()) return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      const time = context.currentTime + delay;
      const length = Math.min(seconds, buffer.duration);
      source.buffer = buffer;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(level, time + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
      source.connect(gain).connect(context.destination);
      audienceRef.current.add(source);
      source.onended = () => {
        audienceRef.current.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      source.start(time, 0, length);
    };
    const syntheticClaps = () => {
      if (!stillCurrent()) return;
      const buffer = context.createBuffer(
        1,
        Math.ceil(context.sampleRate * 0.065),
        context.sampleRate,
      );
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1)
        samples[i] =
          (Math.random() * 2 - 1) * Math.exp(-i / (samples.length / 5));
      for (let i = 0; i < 18; i += 1)
        playAudience(buffer, 0.035, 0.065, i * 0.12 + Math.random() * 0.025);
    };
    const loadAudience = async (url: string, clapFallback: boolean) => {
      try {
        const buffer = await loadBuffer(context, url, controller.signal);
        playAudience(buffer, clapFallback ? 0.16 : 0.1, 3);
      } catch {
        if (clapFallback) syntheticClaps();
      }
    };
    if (AUDIENCE_AUDIO.clapping)
      void loadAudience(AUDIENCE_AUDIO.clapping, true);
    else syntheticClaps();
    if (reaction === "cheering" && cheeringEnabled && AUDIENCE_AUDIO.cheering)
      void loadAudience(AUDIENCE_AUDIO.cheering, false);
    // Bounds network wait and playback even if a configured recording is long.
    audienceLoadTimerRef.current = window.setTimeout(
      () => controller.abort(),
      3000,
    );
    audienceTimerRef.current = window.setTimeout(stopAudience, 6500);
  }, [
    reaction,
    enabled,
    playing,
    cheeringEnabled,
    ensureContext,
    stopAudience,
  ]);

  useEffect(
    () => () => {
      stopClip();
      stopAudience();
      cacheRef.current.clear();
      const context = contextRef.current;
      contextRef.current = null;
      if (context) {
        context.onstatechange = null;
        void context.close().catch(() => undefined);
      }
    },
    [stopClip, stopAudience],
  );

  let status: "off" | "placeholder" | "loading" | "playing" | "error" = "off";
  if (enabled && playing && tune && offset < duration) {
    if (!supported || contextFailed || preview.error || clip?.failed)
      status = "error";
    else if (!audioSrc) status = "placeholder";
    else if (!clip?.buffer || !contextRunning) status = "loading";
    else status = "playing";
  }
  return { supported, status, unlockAudio };
}
