import type { Metadata } from "next";

import { PageHeader, PageShell } from "@/components/layout/PageShell";
import { SettingsView } from "@/features/settings/SettingsView";

export const metadata: Metadata = {
  title: "Settings",
  description: "Choose an AI provider, save an encrypted key on this device, and set preferences.",
  alternates: { canonical: "/settings" },
};

export default function SettingsPage() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="Settings"
        title="Bring your own key"
        lead="Pick the AI provider you trust for the optional explanation. Your key is encrypted on this device and sent only to that provider. The structure, heat map and evidence never need a key."
      />
      <SettingsView />
    </PageShell>
  );
}
