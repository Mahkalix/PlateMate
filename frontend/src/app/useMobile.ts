import { useSyncExternalStore } from "react";

const mobile = window.matchMedia("(max-width: 600px)");
function subscribe(onChange: () => void) {
  mobile.addEventListener("change", onChange);
  return () => mobile.removeEventListener("change", onChange);
}

export function useMobile() {
  return useSyncExternalStore(subscribe, () => mobile.matches);
}
