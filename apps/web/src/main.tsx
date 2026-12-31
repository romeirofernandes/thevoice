import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { App } from "./App.js";
import "./styles.css";

const root = document.getElementById("root")!,
  app = (
    <StrictMode>
      <App />
    </StrictMode>
  );
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
