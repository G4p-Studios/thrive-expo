import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/** Choices about how Thrive shows things, kept on this device. */
export interface Preferences {
  /** Start silent, looping animations by themselves. */
  playAnimations: boolean;
  /** Show media marked as sensitive without asking first. */
  showSensitiveMedia: boolean;
}

const KEY = 'thrive_preferences';

let preferences: Preferences = { playAnimations: false, showSensitiveMedia: false };
let loaded = false;
const listeners = new Set<() => void>();

function apply(next: Preferences): void {
  preferences = next;
  listeners.forEach(listener => listener());
}

async function load(): Promise<void> {
  try {
    const saved =
      Platform.OS === 'web' ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    if (saved) apply({ ...preferences, ...JSON.parse(saved) });
  } catch (error) {
    console.warn('[Preferences] Could not read them:', error);
  }
}

function subscribe(listener: () => void): () => void {
  // Read the first time anything asks, rather than while the app starts.
  if (!loaded) {
    loaded = true;
    load();
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const read = () => preferences;

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, read, read);
}

export async function setPreference<K extends keyof Preferences>(
  key: K,
  value: Preferences[K]
): Promise<void> {
  apply({ ...preferences, [key]: value });
  try {
    const saved = JSON.stringify(preferences);
    if (Platform.OS === 'web') localStorage.setItem(KEY, saved);
    else await SecureStore.setItemAsync(KEY, saved);
  } catch (error) {
    console.warn('[Preferences] Could not save them:', error);
  }
}
