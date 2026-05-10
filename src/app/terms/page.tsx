import type { Metadata } from "next";

import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";

export const metadata: Metadata = {
  title: "Terms of Use — attend",
  description: "Plain rules for using this tool.",
};

export default function TermsPage() {
  return (
    <LegalLayout
      eyebrow="Terms of Use"
      title="Plain rules."
      updated="2026-05-10"
    >
      <p className="text-base leading-relaxed text-foreground/90">
        This page is the agreement between you and the people who built and
        run this tool. By creating an account or pairing your portal, you
        agree to what&apos;s below. None of it is unusual — but read it once
        so we&apos;re on the same page.
      </p>

      <LegalSection number="01" title="What this is">
        <p>
          A small, independent tool built in spare time to make attendance
          marking less of a daily chore. It&apos;s offered free of charge,
          with no advertising, no upsell, and no expectation of profit.
          It is not a product, a service in the commercial sense, or a
          startup in disguise.
        </p>
        <p>
          We are not affiliated with, endorsed by, or operating on behalf of
          any college, university, or attendance platform. This tool sits
          alongside those systems, not inside them.
        </p>
      </LegalSection>

      <LegalSection number="02" title="Freedom to explore">
        <p>
          We built this because attendance, as it&apos;s commonly enforced,
          treats students as a logistics problem. We think students deserve
          their time back. Use of this tool is your choice and your
          responsibility — we provide it because we believe people should
          have agency over their own day, not because we think every use of
          it is wise or sanctioned.
        </p>
        <p>
          That said: we don&apos;t condone academic dishonesty, fraud,
          impersonation, or any deliberate circumvention of rules your
          institution has made clear. If your school&apos;s policy forbids
          this kind of automation and you use it anyway, that is between
          you and your school. We&apos;re not party to that conversation.
        </p>
      </LegalSection>

      <LegalSection number="03" title="What you agree to">
        <p>You agree:</p>
        <ul className="ml-5 list-disc space-y-2">
          <li>
            to use the tool for marking <em>your own</em> attendance only,
            on classes you are actually enrolled in
          </li>
          <li>
            not to share your account, your portal session, or pairing
            credentials with anyone else
          </li>
          <li>
            not to use the tool to commit fraud, harm other students, or
            misrepresent attendance for someone who isn&apos;t you
          </li>
          <li>
            not to attempt to attack, reverse-engineer for malicious ends,
            or stress-test our systems without permission
          </li>
          <li>
            to follow your institution&apos;s rules, even where they&apos;re
            stricter than ours
          </li>
        </ul>
      </LegalSection>

      <LegalSection number="04" title="What we provide, and don't provide">
        <p>
          The tool is offered <strong>as is</strong>. We make a real effort
          to keep it working, but we don&apos;t guarantee it will be
          available, accurate, or compatible with your portal at any given
          moment. Portals change without warning; we adapt as fast as we
          can, but breakage happens.
        </p>
        <p>
          We do not promise that attendance will always be marked
          successfully. The result depends on your portal&apos;s state,
          network conditions, your account status, and forces outside our
          control. Treat the tool as a convenience, not a guarantee.
        </p>
      </LegalSection>

      <LegalSection number="05" title="Limits of liability">
        <p>
          To the maximum extent allowed by law, we are not liable for: lost
          attendance, missed classes, academic consequences, account
          suspensions, lost time, or any other direct or indirect harm
          arising from use of this tool. The tool is free; you use it at
          your own risk.
        </p>
      </LegalSection>

      <LegalSection number="06" title="Account life">
        <p>
          We may pause or revoke your account if you abuse the tool, attack
          the system, or use it in ways that harm other users or violate
          these terms. We&apos;ll usually try to tell you why first, but in
          urgent cases we&apos;ll act first and explain after.
        </p>
        <p>
          You can stop using the tool at any time. See the Privacy page for
          how to ask us to delete your data.
        </p>
      </LegalSection>

      <LegalSection number="07" title="Changes to these terms">
        <p>
          If we update these terms in any meaningful way, we&apos;ll bump
          the &quot;last updated&quot; date at the top. Continued use of
          the tool after a change means you accept the new version. If
          something in the new version doesn&apos;t sit right with you, ask
          us to delete your account.
        </p>
      </LegalSection>

      <LegalSection number="08" title="Where these terms apply">
        <p>
          These terms govern your use of the tool wherever you happen to
          be. If a part of them turns out to be unenforceable in your
          jurisdiction, the rest still applies.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
