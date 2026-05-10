import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function Hero() {
  return (
    <section className="relative overflow-hidden border-b border-border/60">
      {/* subtle radial backdrop — invisible on white, glows in dark */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 [background:radial-gradient(60%_60%_at_50%_0%,oklch(0.4_0_0/0.25),transparent_60%)] dark:[background:radial-gradient(60%_60%_at_50%_0%,oklch(0.7_0_0/0.10),transparent_60%)]"
      />

      <div className="mx-auto max-w-4xl px-4 pt-20 pb-24 text-center sm:px-6 sm:pt-28 sm:pb-32 lg:px-8">
        <Badge
          variant="secondary"
          className="mb-6 border border-border/60 font-mono text-[10px] tracking-wider uppercase"
        >
          Attendance, on autopilot
        </Badge>

        <h1 className="text-balance text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl">
          Your class scans once.
          <br />
          <span className="text-muted-foreground">
            Everyone gets marked present.
          </span>
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
          Pair your portal once via a browser bookmark. From then on, a single
          QR scan from anyone in the room marks the whole class — quietly, in
          the background, without a password ever leaving your hands.
        </p>

        <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button size="lg" asChild className="w-full sm:w-auto">
            <Link href="/sign-up">
              Get started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button size="lg" variant="ghost" asChild className="w-full sm:w-auto">
            <Link href="/sign-in">I already have an account</Link>
          </Button>
        </div>

        <p className="mt-6 font-mono text-xs text-muted-foreground/80">
          No extension. No install. No password sharing.
        </p>
      </div>
    </section>
  );
}

export default Hero;
