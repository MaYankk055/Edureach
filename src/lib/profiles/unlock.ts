"use client";

/**
 * Which profile has been unlocked with its PIN in this browser session. sessionStorage is
 * cleared when the app is closed, so a sibling re-opening the app must enter the PIN again.
 */
const KEY = "edureach-unlocked";

export function markUnlocked(profileId: string) {
  try {
    sessionStorage.setItem(KEY, profileId);
  } catch {
    /* storage unavailable (private mode): PIN will simply be asked again */
  }
}

export function isUnlocked(profileId: string): boolean {
  try {
    return sessionStorage.getItem(KEY) === profileId;
  } catch {
    return false;
  }
}

export function clearUnlocked() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
