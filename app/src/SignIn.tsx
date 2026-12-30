/** Signs the user in to an agent. The agent does it, alone or in a terminal of its own: Semper sees no password. */
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { learnLogins, useLogins } from "./logins";
import { t } from "./strings";
import type { Given } from "./Welcome";

const InstallTerminal = lazy(() => import("./InstallTerminal"));

/** `ways`: what signs in, one button for each. `below`: what the agent asks, on a line of its own. */
export function useSignIn(agent: string, onError: (problem: string | null) => void) {
  const login = useLogins()[agent] ?? null;
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(true);
  const [given, setGiven] = useState<Given | null>(null);
  const there = useRef(true);
  const attempt = async (work: Promise<unknown>) => {
    try {
      await work;
    } catch (reason) {
      const problem = String(reason);
      if (there.current && problem !== "sign_in_stopped") onError(t.agentProblem(problem));
    }
  };
  const look = async () => {
    setAsked(true);
    await attempt(api.agentLogin(agent).then((next) => learnLogins({ [agent]: next })));
    if (there.current) setAsked(false);
  };
  useEffect(() => {
    there.current = true;
    void look();
    return () => void (there.current = false);
  }, [agent]);
  const alone = async (work: Promise<unknown>) => {
    onError(null);
    setBusy(true);
    await attempt(work);
    if (there.current) setBusy(false);
  };

  let ways: ReactNode = null;
  const end = () => {
    setGiven(null);
    void look();
  };
  if (busy || given) {
    ways = (
      <button type="button" onClick={() => (given ? end() : void api.stopSignIn())}>
        {t.stopSignIn}
      </button>
    );
  } else if (!login && !asked) {
    ways = (
      <button
        type="button"
        onClick={() => {
          onError(null);
          void look();
        }}
      >
        {t.tryAgain}
      </button>
    );
  } else if (login && login.state !== "not_needed") {
    // Another account, or another key: the button then says what the agent calls it.
    const more = login.state === "signed_in";
    ways = login.ways.map((way) => (
      <button
        key={way.id}
        type="button"
        className={more ? "quiet" : undefined}
        title={way.description ?? undefined}
        onClick={() => {
          onError(null);
          if (way.terminal) setGiven({ agent, way: way.id });
          else void alone(api.signInAgent(agent, way.id));
        }}
      >
        {more || login.ways.length > 1 ? way.name : t.signIn}
      </button>
    ));
  }
  const below = given && (
    <Suspense>
      <InstallTerminal given={given} onError={(problem) => onError(t.agentProblem(problem))} onEnd={end} />
    </Suspense>
  );
  const known = login && (login.state !== "unknown" || !asked) ? login.state : asked ? "looking" : "unknown";
  const said = busy ? t.signingIn : t.agentLogin[known];
  return { login, said, ways, below, leave: () => alone(api.signOutAgent(agent)), busy };
}

/** Under the message that says that the agent knows no account. */
export function SignIn({ agent }: { agent: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  const { said, ways, below } = useSignIn(agent, setProblem);
  return (
    <div className="sign-in">
      <p>{problem ?? said}</p>
      {ways}
      {below}
    </div>
  );
}
