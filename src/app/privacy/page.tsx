import type { Metadata } from "next";

import { LegalLayout, LegalSection } from "@/components/legal/LegalLayout";

export const metadata: Metadata = {
  title: "Privacy — attend",
  description:
    "What we collect, how we keep it safe, and how to make us forget you.",
};

export default function PrivacyPage() {
  return (
    <LegalLayout
      eyebrow="Privacy"
      title="Your data, in plain words."
      updated="2026-05-10"
    >
      <p className="text-base leading-relaxed text-foreground/90">
        Short version: we only keep what we need to mark attendance for you,
        we encrypt it end-to-end, and we never share it with anyone. The long
        version is below — written to be readable, not intimidating.
      </p>

      <LegalSection number="01" title="What we collect">
        <p>
          When you sign up, we get your email address and a randomly assigned
          account ID through our sign-in provider. That&apos;s how you log in
          and how we tell accounts apart.
        </p>
        <p>
          When you pair your college portal account, we receive a one-time
          handoff token from your browser. We use that token to keep a
          background session with your portal so attendance can be marked on
          your behalf. We store that session and a refresh credential — both
          encrypted — so we can keep the session alive without bothering you
          to re-pair every day.
        </p>
        <p>
          Once you&apos;re paired, every time attendance gets marked we record
          a small log row: when, which class, and whether it succeeded. That
          lets us show you your attendance percentage and bunk math.
        </p>
      </LegalSection>

      <LegalSection number="02" title="What we never see">
        <p>
          We never see your portal password. We never see your Microsoft
          password. The pair flow happens entirely inside your own browser —
          you sign in with your college credentials on the actual portal,
          and we only receive a session token afterward.
        </p>
        <p>
          We don&apos;t track what you read in class, what your grades are,
          who your friends are, or anything outside of attendance.
        </p>
      </LegalSection>

      <LegalSection number="03" title="How we keep it safe">
        <p>
          The session token we hold for your portal is encrypted end-to-end
          before it touches our database. The keys that unlock it are stored
          separately from the database itself, so even somebody with full
          database access cannot read your session. They&apos;d see only
          encrypted bytes.
        </p>
        <p>
          Communication between your browser, our servers, and your college
          portal is always over HTTPS. Nothing about your account is ever
          sent in clear text over the network.
        </p>
      </LegalSection>

      <LegalSection number="04" title="Where it lives">
        <p>
          Our infrastructure runs on standard cloud providers (database in
          Singapore, application servers in India and Singapore). Cookies
          for your sign-in stay in your browser only. We don&apos;t use any
          third-party tracking pixels.
        </p>
      </LegalSection>

      <LegalSection number="05" title="Who else sees it">
        <p>
          Nobody. We do not sell, share, trade, or rent your data. We do not
          run ads. We don&apos;t have business deals with anyone who would
          benefit from knowing you exist.
        </p>
        <p>
          The only outsiders who touch your data are: the sign-in provider
          we use to authenticate you, the cloud provider that hosts our
          servers, and your college portal — which already has your data
          before we entered the picture.
        </p>
      </LegalSection>

      <LegalSection number="06" title="How long we keep it">
        <p>
          As long as your account is active, we keep your encrypted portal
          session and your attendance log. If you stop using the app, we
          continue to hold your data unless you ask us to delete it.
        </p>
        <p>
          Attendance log rows older than 90 days may be cleaned up
          automatically to keep our database lean.
        </p>
      </LegalSection>

      <LegalSection number="07" title="Making us forget you">
        <p>
          You can ask us to delete everything tied to your account at any
          time. Send a note to the contact below; we&apos;ll wipe your row,
          your encryption keys, and any logs within seven days. Once
          it&apos;s gone, it&apos;s gone — we keep no backups beyond that
          window.
        </p>
        <p>
          You can also stop using the app: even without deletion, we
          can&apos;t use your portal session for anything outside of marking
          attendance.
        </p>
      </LegalSection>

      <LegalSection number="08" title="Changes to this page">
        <p>
          If we change anything material about how we handle your data,
          we&apos;ll update this page and bump the &quot;last updated&quot;
          date at the top. There&apos;s no email blast — check back here if
          you want to keep tabs.
        </p>
      </LegalSection>

      <LegalSection number="09" title="Contact">
        <p>
          Reach us through the contact link in the dashboard, or whatever
          channel you originally got the pairing instructions from.
        </p>
      </LegalSection>
    </LegalLayout>
  );
}
