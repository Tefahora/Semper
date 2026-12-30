import { openUrl } from "@tauri-apps/plugin-opener";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { type Account, accountsOf, keep, type Kept, type Paid, total } from "./accounts";
import { api, type Spent } from "./api";
import { Gauge } from "./icons";
import { current, isTight } from "./limits";
import { Mark, SellerMark } from "./Mark";
import { preferences, setPreferences, subscribe } from "./preferences";
import { Limits, Ring } from "./Progress";
import type { State } from "./state";
import { t } from "./strings";
import { useClock } from "./ProjectName";

const ID = "usage-menu";
/** As a tip: the pointer often only goes past. */
const WAIT = 350;
/** How many accounts have a line of their own. */
const LINES = 3;

/** What each agent told of its account. Nothing is worked out: no figure when it tells none. */
export function UsageBar({ state }: { state: State }) {
  const { usage } = useSyncExternalStore(subscribe, preferences);
  const [spent, setSpent] = useState<Spent[]>([]);
  // A day ends, and so do the periods of the limits.
  useClock(60_000);
  const glance = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const leave = () => {
    clearTimeout(timer.current);
    glance.current?.hidePopover();
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  const day = new Date().setHours(0, 0, 0, 0);
  useEffect(() => {
    let last = true;
    // Without it, the limits are still true.
    api.spent(day).then((list) => last && setSpent(list), console.warn);
    return () => {
      last = false;
    };
  }, [day, state.payments]);

  const all = accountsOf(state, spent, usage, day);
  if (!state.overview?.agents.some(({ on }) => on)) return null;
  const shown = all.filter((one) => one.shown);
  const told = shown.filter((one) => current(one.limits).length + one.paid.length > 0);
  return (
    <>
      <button
        className="usage"
        popoverTarget={ID}
        aria-haspopup="dialog"
        aria-description={t.usageTitle}
        onPointerEnter={(event) => {
          const button = event.currentTarget;
          if (event.pointerType === "touch") return;
          timer.current = window.setTimeout(() => {
            if (button.isConnected && !document.getElementById(ID)?.matches(":popover-open"))
              glance.current?.showPopover({ source: button });
          }, WAIT);
        }}
        onPointerLeave={leave}
        onPointerDown={leave}
        onKeyDown={leave}
      >
        {shown.slice(0, LINES).map((one) => (
          <Line key={one.key} account={one} />
        ))}
        {shown.length > LINES && (
          <span className="others">
            <span>{t.usageOthers(shown.length - LINES)}</span>
            <small>{priceOf(total(shown.slice(LINES).flatMap(({ paid }) => paid)))}</small>
          </span>
        )}
        {shown.length === 0 && (
          <span>
            <Gauge />
            <span>{t.usage}</span>
          </span>
        )}
      </button>
      {told.length > 0 && (
        // The button already says it to a screen reader, and a click opens the rest.
        <div className="menu usage-menu glance" ref={glance} popover="manual" aria-hidden>
          {told.map((one) => (
            <section key={one.key}>
              <Head account={one} />
              <Figures account={one} />
            </section>
          ))}
        </div>
      )}
      <div className="menu usage-menu" id={ID} popover="auto" role="dialog" aria-label={t.usageTitle}>
        {all.map((one) => (
          <Detail key={one.key} account={one} />
        ))}
        {all.length === 0 && (
          <section>
            <p>{t.usageNone}</p>
          </section>
        )}
      </div>
    </>
  );
}

/** One sum for each currency. */
const priceOf = (paid: Paid[]) => paid.map((one) => t.price(one)).join(" + ");

const Logo = ({ account: { seller, id, name, brand } }: { account: Account }) =>
  seller ? <SellerMark id={id} name={name} /> : <Mark brand={brand} />;

/** An account in one figure: the limit that comes first, or what was paid today. A click tells the rest. */
function Line({ account }: { account: Account }) {
  const { name, paid, limits } = account;
  const known = current(limits);
  // That of one model matters only when it is near: the user may work with another.
  const first = known
    .filter((limit) => limit.pool === known[0]!.pool || isTight(limit))
    .toSorted((a, b) => (b.percent ?? 100) - (a.percent ?? 100))[0];
  const cost = priceOf(paid);
  return (
    <span className={first && isTight(first) ? "tight" : undefined}>
      <Logo account={account} />
      <span>{name}</span>
      {first ? (
        <>
          <small>{Math.round(first.percent ?? 100)} %</small>
          <Ring share={Math.min(1, (first.percent ?? 100) / 100)} />
        </>
      ) : (
        cost && <small>{cost}</small>
      )}
    </span>
  );
}

/** Its name, and what goes at the end of the line. */
function Head({ account, children }: { account: Account; children?: ReactNode }) {
  return (
    <h3>
      <Logo account={account} />
      <span>{account.name}</span>
      {children}
    </h3>
  );
}

function Figures({ account: { paid, parts, limits } }: { account: Account }) {
  const known = current(limits);
  return (
    <>
      {known.length > 0 && <Limits limits={known} />}
      {paid.length > 0 && (
        <div className="line">
          {t.spentToday}
          <strong>{priceOf(paid)}</strong>
        </div>
      )}
      {parts.length > 1 &&
        parts.map((part) => (
          <div className="line part" key={part.agent}>
            <span>{part.name}</span>
            <span>{priceOf(part.paid)}</span>
          </div>
        ))}
    </>
  );
}

function Detail({ account }: { account: Account }) {
  const { page, told, paid, parts, limits, kept } = account;
  const known = current(limits);
  return (
    <section>
      <Head account={account}>
        {page && (
          <button className="quiet" onClick={() => void openUrl(page)}>
            {t.usageAccount}
          </button>
        )}
      </Head>
      <Figures account={account} />
      {known.length > 0 && (
        <p>{t.usageTold(told, t.ago(Math.max(...known.map(({ toldAt }) => toldAt))))}</p>
      )}
      {parts.length > 0 && <p>{parts.length > 1 ? t.usageCosts : t.usageCost(parts[0]!.name)}</p>}
      {known.length + paid.length === 0 && <p>{limits.length > 0 ? t.usageAgain : t.usageNone}</p>}
      <label className="line">
        <span>{t.usageShow}</span>
        <select
          value={kept}
          onChange={(event) =>
            setPreferences({ usage: keep(account, event.target.value as Kept, preferences().usage) })
          }
        >
          {(["today", "always", "never"] as const).map((value) => (
            <option key={value} value={value}>
              {t.usageShown[value]}
            </option>
          ))}
        </select>
      </label>
    </section>
  );
}
