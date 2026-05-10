import { Bookmark, Lock, QrCode, RefreshCcw } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type Capability = {
  icon: LucideIcon;
  title: string;
  body: string;
};

const capabilities: Capability[] = [
  {
    icon: QrCode,
    title: "One scan, the whole class is in",
    body: "Any enrolled student's scan triggers attendance for everyone signed up to that period. The room only needs one phone pointed at the QR.",
  },
  {
    icon: Bookmark,
    title: "Pair once with a bookmark",
    body: "Drag a bookmark to your bar, sign in to your portal once, and you're done. No browser extension. No app to install. No password to share.",
  },
  {
    icon: RefreshCcw,
    title: "Stays paired all semester",
    body: "A server-side refresh chain quietly keeps your session alive in the background. There's no daily re-login, no Monday morning surprises.",
  },
  {
    icon: Lock,
    title: "Your credentials never sit in plaintext",
    body: "Refresh tokens are envelope-encrypted with a per-user data key, wrapped under a master key that lives outside the database.",
  },
];

export function Capabilities() {
  return (
    <section
      id="how"
      className="border-b border-border/60 py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-14 max-w-2xl text-center">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
            Capabilities
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Built for the way classrooms actually work
          </h2>
          <p className="mt-4 text-base text-muted-foreground">
            Four pieces, working together so you can keep your phone in your
            pocket.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6">
          {capabilities.map((cap) => {
            const Icon = cap.icon;
            return (
              <Card
                key={cap.title}
                className="group border-border/60 bg-card/40 transition-colors hover:bg-card/80"
              >
                <CardHeader>
                  <div className="mb-2 inline-flex h-9 w-9 items-center justify-center rounded-md border border-border/60 bg-background text-foreground">
                    <Icon className="h-4 w-4" aria-hidden />
                  </div>
                  <CardTitle className="text-lg">{cap.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-[15px] leading-relaxed">
                    {cap.body}
                  </CardDescription>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Capabilities;
