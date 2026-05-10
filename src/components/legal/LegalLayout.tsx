import * as React from "react";

import { Nav } from "@/components/landing/Nav";
import { Footer } from "@/components/landing/Footer";

interface LegalLayoutProps {
  eyebrow: string;
  title: string;
  updated: string;
  children: React.ReactNode;
}

/**
 * Shared chrome for /privacy, /terms, /disclaimer. Same Nav + Footer as the
 * landing so the rest of the site stays cohesive. Content is centered in a
 * comfortable reading column with consistent typography rhythm.
 */
export function LegalLayout({
  eyebrow,
  title,
  updated,
  children,
}: LegalLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Nav />
      <main className="flex-1 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        <article className="mx-auto max-w-3xl">
          <header className="mb-10 space-y-3 border-b border-border/60 pb-8">
            <p className="font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
              {eyebrow}
            </p>
            <h1 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              {title}
            </h1>
            <p className="font-mono text-xs text-muted-foreground/80">
              Last updated {updated}
            </p>
          </header>
          <div className="space-y-10 text-pretty leading-relaxed text-foreground/90">
            {children}
          </div>
        </article>
      </main>
      <Footer />
    </div>
  );
}

interface SectionProps {
  number: string;
  title: string;
  children: React.ReactNode;
}

/**
 * One numbered section inside a legal page. Mono number + clean title +
 * paragraph(s) of body. Mirrors the typography rhythm used on landing.
 */
export function LegalSection({ number, title, children }: SectionProps) {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline gap-3">
        <span className="font-mono text-xs font-medium text-muted-foreground">
          {number}
        </span>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      </div>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
        {children}
      </div>
    </section>
  );
}
