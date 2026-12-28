"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  LockKeyhole,
  Pause,
  Play,
  Square,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { useRecorder } from "@/lib/hooks/useRecorder";
import { AudioWaveform } from "@/components/recording/AudioWaveform";
import { RecordingTimer } from "@/components/recording/RecordingTimer";
import { RecentLetters } from "@/components/stories/Letters";
import {
  saveDraft,
  removeDraft,
  getDraft,
  type Draft,
} from "@/lib/recording-drafts";
import { uploadLetter } from "@/lib/upload-letter";

const prompts = [
  ["Who taught you", "to swim?", "lake"],
  ["What did home", "smell like?", "0"],
  ["Where did you", "learn to drive?", "1"],
  ["How did you", "fall in love?", "2"],
  ["Where would you", "go back to?", "3"],
];
function Playback({ blob }: { blob: Blob }) {
  const audio = useRef<HTMLAudioElement>(null);
  const download = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    if (audio.current) audio.current.src = url;
    if (download.current) download.current.href = url;
    return () => URL.revokeObjectURL(url);
  }, [blob]);
  return (
    <>
      <audio ref={audio} controls aria-label="Listen to your recording" />
      <a
        ref={download}
        download={
          "My letter." +
          (blob.type.includes("mp4")
            ? "m4a"
            : blob.type.includes("ogg")
              ? "ogg"
              : "webm")
        }
      >
        Download a copy
      </a>
    </>
  );
}
export default function RecordPage() {
  const router = useRouter();
  const [owner, setOwner] = useState("");
  const [index, select] = useState(0);
  const [a, b, photo] = prompts[index];
  const question = a + " " + b;
  const [draft, setDraft] = useState<Draft>();
  const [saving, setSaving] = useState(false);
  const [stored, setStored] = useState(false);
  const [message, say] = useState("");
  const [sessionError, setSessionError] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const busy = useRef(false);
  const seconds = useRef(0);
  const [ready, setReady] = useState(false);
  const capture = useCallback(
    async (blob: Blob) => {
      if (!blob.size) {
        say("No audio was captured. Please try again.");
        return;
      }
      const d = {
        owner,
        id: crypto.randomUUID(),
        prompt: question,
        seconds: seconds.current,
        blob,
        pending: false,
      };
      setDraft(d);
      setStored(false);
      try {
        await saveDraft(d);
        setStored(true);
      } catch {
        say(
          "This browser can’t store a draft. Download a copy before leaving.",
        );
      }
    },
    [owner, question],
  );
  const {
    state,
    duration,
    error,
    analyserNode,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
    discardRecording,
  } = useRecorder(capture);
  const live = state === "recording" || state === "paused";
  useEffect(() => {
    seconds.current = duration;
  }, [duration]);
  const submit = useCallback(
    async (d: Draft) => {
      if (busy.current) return;
      busy.current = true;
      setSaving(true);
      say("");
      const pending = { ...d, pending: true };
      setDraft(pending);
      try {
        await saveDraft(pending)
          .then(() => setStored(true))
          .catch(() => setStored(false));
        if (!navigator.onLine)
          throw new Error(
            "Offline. Keep this page open and we’ll retry when you reconnect.",
          );
        await uploadLetter(d);
        await removeDraft(d.id).catch(() =>
          toast.warning("Saved online. Could not clear the device copy."),
        );
        dialog.current?.close();
        setDraft(undefined);
        discardRecording();
        toast.success("Recording saved. Your letter is being written.");
        router.push("/stories");
      } catch (e) {
        say(
          e instanceof Error ? e.message : "Unable to save. Please try again.",
        );
      } finally {
        busy.current = false;
        setSaving(false);
      }
    },
    [discardRecording, router],
  );
  useEffect(() => {
    let active = true;
    const db = createClient();
    let account = "";
    const {
      data: { subscription },
    } = db.auth.onAuthStateChange((event, session) => {
      if (
        account &&
        (event === "SIGNED_OUT" || (session && account !== session.user.id))
      ) {
        active = false;
        window.location.reload();
      }
    });
    async function load() {
      const {
        data: { session },
      } = await db.auth.getSession();
      if (!active) return;
      if (!session) {
        setSessionError(true);
        return;
      }
      account = session.user.id;
      setOwner(account);
      const saved = await getDraft(session.user.id).catch(() => undefined);
      if (!active) return;
      if (saved) {
        setStored(true);
        setDraft(saved);
        if (saved.pending && navigator.onLine) void submit(saved);
      }
      setReady(true);
    }
    load().catch(() => {
      if (active) setSessionError(true);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [submit]);
  useEffect(() => {
    const retry = () => {
      if (draft?.pending) void submit(draft);
    };
    const prevent = (e: BeforeUnloadEvent) => {
      if (live || (draft && !stored)) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("online", retry);
    window.addEventListener("beforeunload", prevent);
    return () => {
      window.removeEventListener("online", retry);
      window.removeEventListener("beforeunload", prevent);
    };
  }, [draft, live, stored, submit]);
  const finish = useCallback(async () => {
    const blob = await stopRecording();
    if (blob) await capture(blob);
  }, [stopRecording, capture]);
  useEffect(() => {
    if (duration >= 600 && state === "recording") void finish();
  }, [duration, state, finish]);
  function begin() {
    dialog.current?.showModal();
    if (draft) return;
    say("");
    seconds.current = 0;
    navigator.vibrate?.(15);
    void startRecording();
  }
  async function close(discard = false) {
    if (saving) return;
    if (discard || live) {
      if (!confirm("Discard this recording?")) return;
      if (draft)
        try {
          await removeDraft(draft.id);
        } catch {
          if (stored) {
            say("Couldn’t remove the saved draft.");
            return;
          }
        }
      setDraft(undefined);
      setStored(false);
    }
    if (!draft || discard) discardRecording();
    dialog.current?.close();
  }
  function move(n: number) {
    select((i) => (i + n + prompts.length) % prompts.length);
  }
  return (
    <>
      <section
        className={"tp-hero" + (index ? " tp-other" : "")}
        onTouchStart={(e) => {
          const t = e.touches[0];
          touch.current =
            e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0];
          if (!touch.current || !t) return;
          const dx = t.clientX - touch.current.x,
            dy = t.clientY - touch.current.y;
          if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5)
            move(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        <Image
          fill
          unoptimized
          preload
          src={"/memories/" + photo + ".webp"}
          alt=""
        />
        <div>
          <p className="tp-legend">A question for you</p>
          <h1 aria-live="polite">
            {a}
            <br />
            <i>{b}</i>
          </h1>
          <button
            type="button"
            className="tp-seal"
            disabled={!ready || saving}
            onClick={begin}
          >
            <Image
              width={105}
              height={105}
              src="/memories/wax.webp"
              alt=""
              unoptimized
            />
            <span>
              <strong>
                {saving
                  ? "Saving…"
                  : draft
                    ? "Review recording"
                    : "Start recording"}
              </strong>
              <small>
                <LockKeyhole size={14} />
                {draft
                  ? stored
                    ? "Draft on this device"
                    : "Unsaved recording"
                  : "Private until you share"}
              </small>
            </span>
          </button>
          {sessionError && <a href="/login">Sign in again to record</a>}
        </div>
        <div className="tp-pager">
          <span>More questions</span>
          <button aria-label="Previous question" onClick={() => move(-1)}>
            <ArrowLeft />
          </button>
          <button aria-label="Next question" onClick={() => move(1)}>
            <ArrowRight />
          </button>
        </div>
      </section>
      {owner && <RecentLetters owner={owner} />}
      <dialog
        ref={dialog}
        className="tp-recorder"
        aria-labelledby="record-title"
        onCancel={(e) => {
          e.preventDefault();
          void close();
        }}
      >
        <button
          aria-label="Close recorder"
          className="tp-close"
          disabled={saving}
          onClick={() => close()}
        >
          <X />
        </button>
        <p className="tp-legend">
          {draft
            ? "Your recording"
            : state === "paused"
              ? "Paused"
              : live
                ? "Recording"
                : "New letter"}
        </p>
        <h2 id="record-title">{draft?.prompt ?? question}</h2>
        <RecordingTimer seconds={draft?.seconds ?? duration} />
        {draft ? (
          <>
            <Playback blob={draft.blob} />
            <p>
              {stored
                ? "Draft saved on this device."
                : "Download to keep a copy."}{" "}
              Saving sends your recording for transcription.
            </p>
            <button
              className="tp-cta"
              disabled={saving}
              onClick={() => submit(draft)}
            >
              {saving ? "Saving…" : "Save letter"}
            </button>
          </>
        ) : live ? (
          <>
            <AudioWaveform
              analyser={analyserNode}
              isActive={state === "recording"}
            />
            <p>
              {duration >= 540
                ? 600 - duration + " seconds left"
                : "Up to 10 minutes"}
            </p>
            <div className="tp-controls">
              <button
                onClick={state === "paused" ? resumeRecording : pauseRecording}
              >
                {state === "paused" ? (
                  <>
                    <Play /> Resume
                  </>
                ) : (
                  <>
                    <Pause /> Pause
                  </>
                )}
              </button>
              <button className="tp-cta" onClick={finish}>
                <Square size={15} fill="currentColor" />
                Finish
              </button>
            </div>
          </>
        ) : (
          <p role="status">
            {error ??
              (state === "requesting"
                ? "Allow microphone access to start recording."
                : "Preparing your recording…")}
          </p>
        )}
        {message && <p role="alert">{message}</p>}
        {(live || draft) && (
          <button
            className="tp-discard"
            disabled={saving}
            onClick={() => close(true)}
          >
            Discard recording
          </button>
        )}
      </dialog>
    </>
  );
}
