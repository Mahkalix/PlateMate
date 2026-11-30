const key = "platemate.host-intent";
export function rememberHostIntent() {
  try {
    sessionStorage.setItem(key, "candidature");
  } catch {
    /* Navigation remains available without browser storage. */
  }
}
export function hasHostIntent() {
  try {
    return sessionStorage.getItem(key) === "candidature";
  } catch {
    return false;
  }
}
export function clearHostIntent() {
  try {
    sessionStorage.removeItem(key);
  } catch {
    /* Storage can be unavailable in private sessions. */
  }
}
