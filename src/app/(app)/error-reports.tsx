"use client";

import { useEffect } from "react";
import { consoleInfo } from "@/lib/live/console-info";
import { startErrorReports } from "@/lib/ops/error-report";

/** Errors in this browser go to the service check (lib/ops/error-report.ts). */
export function ErrorReports() {
  useEffect(() => startErrorReports(() => consoleInfo()), []);
  return null;
}
