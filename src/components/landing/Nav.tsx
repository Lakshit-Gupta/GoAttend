import { Brand } from "@/components/landing/Brand";
import { NavAuthActions } from "@/components/landing/NavAuthActions";
import { ThemeToggle } from "@/components/landing/ThemeToggle";

export function Nav() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Brand />

        <nav className="flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          <NavAuthActions />
        </nav>
      </div>
    </header>
  );
}

export default Nav;
