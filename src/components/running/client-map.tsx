"use client";

import dynamic from "next/dynamic";

/** Karte nur im Browser laden (Leaflet braucht window). */
export const ClientRunMap = dynamic(() => import("./run-map").then((m) => m.RunMap), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-xl border border-line bg-bg-2 sm:h-96" />,
});
