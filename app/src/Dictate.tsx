import { useEffect, useRef, useState } from "react";
import { getModel, listen, type Listening, lookForModel, useModel } from "./dictation";
import { api } from "./api";
import { Halt, Microphone } from "./icons";
import { shortcut } from "./shortcuts";
import { t } from "./strings";
import type { Voice } from "./useVoice";
import { Wave } from "./Wave";

type Step = "off" | "opening" | "listening" | "writing";

/** Speaking instead of typing. Its button starts and ends it; Escape gives it up. */
export function Dictate(props: { voice: Voice; onError: (error: string | null) => void }) {
  const [step, setStep] = useState<Step>("off");
  const model = useModel();
  const button = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLDivElement>(null);
  const listening = useRef<Listening | null>(null);
  const level = useRef<(level: number) => void>(() => {});
  const writing = useRef<Promise<void>>(Promise.resolve());
  const gone = useRef(false);
  const latest = useRef(props);
  latest.current = props;

  const start = async () => {
    latest.current.onError(null);
    setStep("opening");
    try {
      if (!(await lookForModel()).ready) {
        setStep("off");
        first.current?.showPopover({ source: button.current! });
        return;
      }
      const now = await listen({
        onLong: () => void finish(),
        onLevel: (now) => level.current(now),
        onWords: (words) => latest.current.voice.hear(words),
      });
      if (gone.current) return now.cancel();
      listening.current = now;
      latest.current.voice.begin();
      setStep("listening");
    } catch (problem) {
      setStep("off");
      latest.current.onError(whyNot(problem));
    }
  };

  const finish = () => {
    const now = listening.current;
    if (now) writing.current = write(now);
    return writing.current;
  };
  const write = async (now: Listening) => {
    listening.current = null;
    setStep("writing");
    try {
      const words = await now.write();
      latest.current.voice.end(words);
      if (!words) latest.current.onError(t.nothingHeard);
    } catch (problem) {
      latest.current.voice.end();
      latest.current.onError(String(problem));
    } finally {
      setStep("off");
    }
  };
  props.voice.finish.current = finish;

  const download = async () => {
    try {
      if ((await getModel()) && first.current?.matches(":popover-open")) {
        first.current.hidePopover();
        await start();
      }
    } catch (problem) {
      latest.current.onError(t.dictationFailed(String(problem)));
    }
  };

  // Nothing listens once the message box is gone. What was said is still written.
  const end = useRef(finish);
  end.current = finish;
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      void end.current();
    };
  }, []);

  useEffect(() => {
    if (step !== "listening") return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      listening.current?.cancel();
      listening.current = null;
      latest.current.voice.cancel();
      setStep("off");
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [step]);

  const label = step === "listening" ? t.dictateEnd : step === "writing" ? t.dictateWriting : t.dictate;
  const keys = step === "off" && shortcut("dictate");
  return (
    <>
      {step === "listening" && <Wave told={level} />}
      <button
        type="button"
        ref={button}
        className={`quiet dictate ${step}`}
        title={keys ? `${label} (${keys})` : label}
        aria-label={label}
        aria-pressed={step === "listening"}
        aria-busy={step === "opening" || step === "writing"}
        onClick={() => {
          if (step === "off") void start();
          else if (step === "listening") void finish();
        }}
      >
        {step === "listening" ? <Halt /> : <Microphone />}
      </button>
      <div className="menu dictation" popover="auto" ref={first}>
        <p>{t.dictationFirst(model.size)}</p>
        {model.came !== null && <progress max={model.size} value={model.came} aria-label={t.dictationGet} />}
        <div className="end">
          {model.came === null ? (
            <button type="button" className="primary" onClick={() => void download()}>
              {t.dictationGet}
            </button>
          ) : (
            <button type="button" onClick={() => void api.stopDictation()}>
              {t.stop}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function whyNot(problem: unknown): string {
  const name = problem instanceof DOMException ? problem.name : "";
  if (name === "NotFoundError") return t.noMicrophone;
  if (name === "NotAllowedError" || name === "NotReadableError") return t.microphoneRefused;
  return String(problem);
}
