import { useSyncExternalStore } from "react";

import { isRecord, isString } from "#/lib/guards";
import type { JsonValue } from "#/lib/json-value";
import { createStore } from "#/lib/storage";

/** How many tools the Recent shelf keeps. */
export const RECENT_LIMIT = 8;

/**
 * A tool as the visitor last saw it. The card copy is stored with the slug so the home page
 * can draw Recent and Favorites without shipping the whole catalogue.
 */
export interface SavedTool {
  slug: string;
  category: string;
  title: string;
  description: string;
}

export interface UserTools {
  recent: readonly SavedTool[];
  favorites: readonly SavedTool[];
}

const EMPTY_TOOLS: UserTools = { recent: [], favorites: [] };

function isSavedTool(value: JsonValue): value is JsonValue & SavedTool {
  return (
    isRecord<Record<string, JsonValue>>(value) &&
    isString(value.slug) &&
    isString(value.category) &&
    isString(value.title) &&
    isString(value.description)
  );
}

function savedTools(value: JsonValue | undefined): SavedTool[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => isSavedTool(item));
}

function readTools(value: JsonValue): UserTools {
  if (!isRecord<Record<string, JsonValue>>(value)) return EMPTY_TOOLS;
  return {
    recent: savedTools(value.recent).slice(0, RECENT_LIMIT),
    favorites: savedTools(value.favorites),
  };
}

const toolsStore = createStore<UserTools>("user.tools", EMPTY_TOOLS, readTools);

function without(list: readonly SavedTool[], slug: string): SavedTool[] {
  return list.filter((item) => item.slug !== slug);
}

/** Tools the visitor opened, newest first. */
export function recentTools(): readonly SavedTool[] {
  return toolsStore.get().recent;
}

/** Tools the visitor starred, newest first. */
export function favoriteTools(): readonly SavedTool[] {
  return toolsStore.get().favorites;
}

/** Moves the tool to the front of Recent, and refreshes its copy wherever it is stored. */
export function recordVisit(tool: SavedTool): void {
  toolsStore.set((current) => ({
    recent: [tool, ...without(current.recent, tool.slug)].slice(0, RECENT_LIMIT),
    favorites: current.favorites.map((item) => (item.slug === tool.slug ? tool : item)),
  }));
}

export function toggleFavorite(tool: SavedTool): void {
  toolsStore.set((current) => ({
    ...current,
    favorites: current.favorites.some((item) => item.slug === tool.slug)
      ? without(current.favorites, tool.slug)
      : [tool, ...current.favorites],
  }));
}

function subscribe(listener: () => void): () => void {
  return toolsStore.subscribe(listener);
}

function snapshot(): UserTools {
  return toolsStore.get();
}

function serverSnapshot(): UserTools {
  return toolsStore.getServerSnapshot();
}

/** The server snapshot is empty, so the prerendered page shows no tools and hydrates cleanly. */
export function useUserTools(): UserTools {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
