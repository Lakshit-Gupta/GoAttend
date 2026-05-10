import Link from "next/link";

import { Brand } from "@/components/landing/Brand";

const year = new Date().getFullYear();

export function Footer() {
  return (
    <footer className="border-t border-border/60">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-md space-y-3">
            <Brand />
            <p className="text-sm leading-relaxed text-muted-foreground">
              Class time should be for learning, or for ignoring the lecture in
              peace — not for chasing a QR code across a crowded room. This
              tool exists so attendance stops being a logistics problem.
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm"
          >
            <Link
              href="/sign-in"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign up
            </Link>
            <Link
              href="/privacy"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Terms of Use
            </Link>
            <Link
              href="/disclaimer"
              className="text-muted-foreground transition-colors hover:text-foreground"
            >
              Disclaimer
            </Link>
          </nav>
        </div>

        <div className="flex flex-col-reverse items-start justify-between gap-3 border-t border-border/60 pt-6 sm:flex-row sm:items-center">
          <p className="font-mono text-xs text-muted-foreground">
            &copy; {year} attend. Built quietly, with care.
          </p>
          <p className="font-mono text-xs text-muted-foreground/80">
            Use it as a tool, not a substitute for showing up.
          </p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
