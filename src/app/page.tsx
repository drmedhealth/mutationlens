import { PageShell } from "@/components/layout/PageShell";
import { Hero } from "@/features/home/Hero";
import { Faq, FinalCta, ForWhom, HowItWorks, SourcesBand } from "@/features/home/Sections";

export default function HomePage() {
  return (
    <PageShell>
      <Hero />
      <HowItWorks />
      <SourcesBand />
      <ForWhom />
      <Faq />
      <FinalCta />
    </PageShell>
  );
}
