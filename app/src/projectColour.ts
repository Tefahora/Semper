import { useLayoutEffect, useSyncExternalStore } from "react";
import type { Conversation } from "./api";
import { preferences, setPreferences, subscribe } from "./preferences";
import { projectOf } from "./state";
import { PROJECT_COLOURS } from "./theme";

type Given = Record<string, number>;

export const projectKey = (folder: string) => folder.replaceAll("\\", "/").toLowerCase();

/** Gives a colour to each project without one: the least used by the others that are there. Those given stay. */
export function giveColours(given: Given, folders: string[]): Given {
  const here = [...new Set(folders.map(projectKey))];
  const all = { ...given };
  for (const key of here) {
    if (all[key]) continue;
    const uses = Array.from({ length: PROJECT_COLOURS }, (_, at) => here.filter((other) => all[other] === at + 1).length);
    all[key] = uses.indexOf(Math.min(...uses)) + 1;
  }
  return Object.keys(all).length === Object.keys(given).length ? given : all;
}

/** Before they are seen: a colour never changes under the eyes. */
export function useProjectColours(conversations: Conversation[]) {
  useLayoutEffect(() => {
    const { projects } = preferences();
    const all = giveColours(projects, conversations.filter(({ loose }) => !loose).map(projectOf));
    if (all !== projects) setPreferences({ projects: all });
  }, [conversations]);
}

export const useProjectColour = (folder: string) =>
  useSyncExternalStore(subscribe, () => preferences().projects[projectKey(folder)] ?? 1);

export const setProjectColour = (folder: string, colour: number) =>
  setPreferences({ projects: { ...preferences().projects, [projectKey(folder)]: colour } });
