import { Separator } from "@/components/ui/separator";

type Step = {
  n: string;
  title: string;
  body: string;
};

const steps: Step[] = [
  {
    n: "01",
    title: "Pair your portal",
    body: "Drag a small bookmark to your browser bar, open your college portal, and click it. That's the entire setup.",
  },
  {
    n: "02",
    title: "Sit through class",
    body: "Show up. Listen. Argue with the lecturer. Whatever it is you do — your phone doesn't need to be involved.",
  },
  {
    n: "03",
    title: "Anyone in the room scans the QR",
    body: "When the QR appears, one scan from any paired student in that period marks attendance for the whole group.",
  },
];

export function HowItWorks() {
  return (
    <section className="border-b border-border/60 py-20 sm:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="mb-14 max-w-2xl">
          <p className="font-mono text-xs tracking-wider text-muted-foreground uppercase">
            How it works
          </p>
          <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
            Three steps. Then never again.
          </h2>
        </div>

        <ol className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border/60 bg-border/60 sm:grid-cols-3">
          {steps.map((step) => (
            <li
              key={step.n}
              className="flex flex-col gap-3 bg-background p-6"
            >
              <span className="font-mono text-xs text-muted-foreground">
                {step.n}
              </span>
              <h3 className="text-base font-medium tracking-tight">
                {step.title}
              </h3>
              <Separator className="opacity-60" />
              <p className="text-sm leading-relaxed text-muted-foreground">
                {step.body}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export default HowItWorks;
