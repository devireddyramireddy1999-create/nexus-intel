import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/globals.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if ("serviceWorker" in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    });
  } else {
    // Dev: register a non-caching worker so push notifications can be tested without stale code.
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js?dev=1").catch(() => undefined);
    });
  }
}
