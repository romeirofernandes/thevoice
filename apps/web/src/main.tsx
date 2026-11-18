import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "@thevoice/react/styles.css";
import "./styles.css";
import "./landing-refinements.css";
const Dashboard = lazy(() => import("./Dashboard"));
const workspace = location.pathname === "/dashboard" || location.pathname === "/dashboard/";
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {workspace ? <Suspense fallback={<p role="status">Loading workspace…</p>}><Dashboard /></Suspense> : <App />}
  </React.StrictMode>,
);
