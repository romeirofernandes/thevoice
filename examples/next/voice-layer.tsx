"use client";
import { useMemo, type ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";
import { VoiceProvider, VoiceWidget, browserHost } from "@thevoice/react";
import { httpPlanner } from "@thevoice/core";
import "@thevoice/react/styles.css";
// Copy into a Next.js host. Supply its actual routes and registered business actions.
export function VoiceLayer({ children }: { children: ReactNode }) {
  const router = useRouter(),
    pathname = usePathname();
  const options = useMemo(
    () => ({
      policy: "registered" as const,
      planner: httpPlanner("/api/voice/plan"),
      host: browserHost({
        routes: [{ id: "route:home", name: "Home", path: "/" }],
        navigate: (path) => router.push(path),
        // browserHost reads current location at execution time, not this render's pathname.
        route: () => window.location.pathname,
      }),
    }),
    [router],
  );
  return (
    <VoiceProvider options={options} transcribeEndpoint="/api/voice/transcribe">
      <div data-current-route={pathname}>{children}</div>
      <VoiceWidget />
    </VoiceProvider>
  );
}
