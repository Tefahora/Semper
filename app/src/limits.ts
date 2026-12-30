/** What an account has left. */
import type { Limit } from "./api";

/** A limit that started again says nothing about the new period. */
export const current = (limits: Limit[]) =>
  limits.filter(({ resetsAt }) => !resetsAt || Date.parse(resetsAt) > Date.now());

export const isTight = ({ percent, status }: Limit) =>
  status === "exceeded" || status === "warning" || (percent ?? 0) >= 80;
