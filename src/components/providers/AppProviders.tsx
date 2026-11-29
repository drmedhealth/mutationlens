"use client";

import { MotionConfig } from "framer-motion";
import { ThemeProvider, useTheme } from "next-themes";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";

import { useSettingsStore } from "@/stores/settingsStore";

function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return (
    <Toaster
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-right"
      closeButton
      richColors
      toastOptions={{ className: "font-sans" }}
    />
  );
}

/** Loads persisted (non-health) settings and key status once on the client. */
function ClientBootstrap() {
  useEffect(() => {
    void useSettingsStore.persist.rehydrate();
    useSettingsStore.getState().refreshStoredKeys();
  }, []);
  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {/* "user": every framer-motion animation respects prefers-reduced-motion. */}
      <MotionConfig reducedMotion="user">
        <ClientBootstrap />
        {children}
        <ThemedToaster />
      </MotionConfig>
    </ThemeProvider>
  );
}
