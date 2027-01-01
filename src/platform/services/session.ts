import { create } from 'zustand/react';

import { request } from '../utils/request';

const API_URL = '/api/Session';
/** Tells the browsers of the owner from the ones of the visitors. */
const SIGNED_IN_KEY = 'cad-editor-signed-in';

type SessionState = { isSignedIn: boolean };

export const useSessionStore = create<SessionState>(() => ({
  isSignedIn: false,
}));

/** Whether the owner signed in there, even if the session is over since. */
export function isOwnerBrowser(): boolean {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) !== null;
  } catch {
    // The storage is not available
    return false;
  }
}

/** Only asks the server in the browsers of the owner. Returns whether they are signed in. */
export async function loadSession(): Promise<boolean> {
  try {
    if (!useSessionStore.getState().isSignedIn && isOwnerBrowser()) {
      const response = await request(API_URL);
      useSessionStore.setState((await response.json()) as SessionState);
    }
  } catch (error) {
    // The apps also work offline
    console.error(error);
  }
  return useSessionStore.getState().isSignedIn;
}

export async function signIn(
  password: string,
  isRemembered: boolean,
): Promise<void> {
  await request(API_URL, { body: { isRemembered, password }, method: 'POST' });
  localStorage.setItem(SIGNED_IN_KEY, 'true');
  useSessionStore.setState({ isSignedIn: true });
}

export async function signOut(isEverywhere = false): Promise<void> {
  await request(`${API_URL}${isEverywhere ? '?everywhere=true' : ''}`, {
    method: 'DELETE',
  });
  localStorage.removeItem(SIGNED_IN_KEY);
  useSessionStore.setState({ isSignedIn: false });
}
