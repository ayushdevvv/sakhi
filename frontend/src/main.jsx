import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import "./premium.css";
import "./reference-theme.css";
import "./sakhisarthi-saas.css";
import "./appearance.css";
import "./product-polish.css";
import "./product-surface.css";

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", async () => {
    try {
      // updateViaCache:none forces the browser to check the current worker script.
      // sw.js v3 safely handles failed navigations and replaces the older worker.
      const registration = await navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" });
      await registration.update().catch(() => undefined);
    } catch (error) {
      // The application remains usable when service-worker installation is blocked.
      console.warn("SakhiSarthi offline support could not be updated:", error);
    }
  });
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode><App /></React.StrictMode>
);
