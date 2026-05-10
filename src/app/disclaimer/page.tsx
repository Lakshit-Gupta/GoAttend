import type { Metadata } from "next";

import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";

export const metadata: Metadata = {
  title: "Disclaimer — attend",
  description: "What this tool is, what it isn't, and what you're responsible for.",
};

export default function DisclaimerPage() {
  return (
    <LegalLayout
      eyebrow="Disclaimer"
      title="What this is, what it isn't."
      updated="2026-05-10"
    >
      <p className="text-base leading-relaxed text-foreground/90">
        This is a non-commercial, independent tool. It exists alongside
        official attendance systems, not as a replacement for them or an
        endorsement from them. Read this once before you decide whether
        the tool fits how you want to use it.
      </p>

      <LegalSection number="01" title="No affiliation">
        <p>
          We are not affiliated with, sponsored by, partnered with, or
          endorsed by any college, university, education ministry, or
          attendance platform. Mentions of third-party portals exist only
          because the tool talks to them — not because we represent them
          or speak for them.
        </p>
        <p>
          Trademarks and product names belong to their respective owners.
          Their use here is descriptive, not promotional.
        </p>
      </LegalSection>

      <LegalSection number="02" title="No warranty">
        <p>
          The tool is provided <strong>as is</strong> and <strong>as
          available</strong>, without warranty of any kind — express or
          implied. That includes warranties of merchantability, fitness for
          a particular purpose, accuracy, reliability, and non-infringement.
        </p>
        <p>
          Attendance marked through this tool reflects what the upstream
          portal tells us. If the portal misreports, ignores, or rolls back
          a mark for any reason, this tool cannot fix that on your behalf.
          Your institution&apos;s record is the source of truth.
        </p>
      </LegalSection>

      <LegalSection number="03" title="Your responsibility">
        <p>
          You are responsible for following your institution&apos;s
          attendance policies. If those policies prohibit the kind of
          automation this tool provides, the policies take precedence —
          our existence does not entitle anyone to ignore them.
        </p>
        <p>
          You are responsible for the credentials, devices, and browsers
          you use with the tool. Don&apos;t install untrusted browser
          extensions on the same browser you pair with; don&apos;t share
          your account or pairing handoff token.
        </p>
      </LegalSection>

      <LegalSection number="04" title="Not advice">
        <p>
          Nothing in this app, on this site, or in any communication from
          us constitutes legal, academic, financial, or professional
          advice. If a decision involves consequences for your education,
          enrollment, or standing, talk to a real human at your
          institution before relying on what this tool says or does.
        </p>
      </LegalSection>

      <LegalSection number="05" title="External links">
        <p>
          The tool may include links or references to third-party sites
          (your portal, sign-in providers, support pages). We don&apos;t
          control those sites and aren&apos;t responsible for their
          content, privacy practices, or availability.
        </p>
      </LegalSection>

      <LegalSection number="06" title="Changes & contact">
        <p>
          We may update this disclaimer over time. The current version is
          always the one on this page. For questions about anything above,
          reach us through the contact link in the dashboard.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
