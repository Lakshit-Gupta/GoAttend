import Link from "next/link";
import { ScanLine } from "lucide-react";

export function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2 text-foreground transition-opacity hover:opacity-80"
      aria-label="Home"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-foreground text-background">
        <ScanLine className="h-4 w-4" aria-hidden />
      </span>
      <span className="font-mono text-sm font-medium tracking-tight">
        attend
      </span>
    </Link>
  );
}

export default Brand;
