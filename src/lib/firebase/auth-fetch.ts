// fetch() wrapper that attaches the current user's Firebase ID token (if any).
// Waits for Firebase to restore the persisted session first, so requests made
// right after page load aren't sent as anonymous.
import { auth } from "@/lib/firebase/client";

export async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();

  const headers = new Headers(init.headers);
  const user = auth.currentUser;
  if (user && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${await user.getIdToken()}`);
  }
  return fetch(input, { ...init, headers });
}
