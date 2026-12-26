import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@thevoice/react/styles.css";
import "./styles.css";
import "./landing-refinements.css";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
