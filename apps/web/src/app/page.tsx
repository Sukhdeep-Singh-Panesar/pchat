import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { ConversationPreview } from "@/components/landing/conversation-preview";
import { PChatBrand } from "@/components/pchat-brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="min-h-dvh bg-card lg:bg-background">
      <div className="mx-auto flex min-h-dvh w-full max-w-[1440px] flex-col pt-4 lg:gap-6 lg:px-10 lg:py-6 xl:px-16">
        <header className="flex h-16 shrink-0 items-center justify-between gap-2 px-4 lg:h-14 lg:px-0">
          <div className="lg:hidden"><PChatBrand variant="mobile" /></div>
          <div className="hidden lg:block"><PChatBrand variant="landing" /></div>
          <nav aria-label="Main navigation" className="flex items-center gap-1 lg:gap-2">
            <ThemeToggle compact />
            <Button asChild variant="ghost" size="lg" className="h-11 rounded-md px-[18px]">
              <Link href="/login">Sign in</Link>
            </Button>
            <Button asChild size="lg" className="hidden h-11 w-32 rounded-md border-0 lg:inline-flex">
              <Link href="/register">Get started</Link>
            </Button>
          </nav>
        </header>

        <main className="flex flex-col gap-5 px-6 pt-4 pb-5 lg:grid lg:flex-1 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] lg:items-center lg:gap-8 lg:p-0 xl:gap-12">
          <section className="grid gap-5 lg:gap-6" aria-labelledby="landing-title">
            <p className="w-fit text-xs leading-[18px] text-primary uppercase lg:rounded-full lg:bg-selected lg:px-3 lg:py-1.5 lg:normal-case">
              A little less noise.
            </p>
            <h1 id="landing-title" className="text-[clamp(1.75rem,9.24vw,2.25rem)] leading-[1.222] font-semibold lg:text-4xl lg:leading-11">
              <span className="block">Your people.</span>
              <span className="block">Your conversations.</span>
              <span className="hidden lg:block">Your own little<br />space.</span>
            </h1>
            <p className="text-sm leading-[22px] text-muted-foreground">
              <span className="lg:hidden">A calm, personal place to keep the conversation going.</span>
              <span className="hidden lg:inline">Simple, personal messaging that brings you closer. Find your people and pick up where you left off.</span>
            </p>
            <Button asChild size="lg" className="h-11 w-full rounded-md border-0 px-4 lg:w-44">
              <Link href="/register">Get started <ArrowRight aria-hidden="true" className="hidden size-3 lg:block" /></Link>
            </Button>
            <p className="hidden text-[13px] leading-5 text-muted-foreground lg:block">Simple. Personal. Connected.</p>
          </section>
          <ConversationPreview />
        </main>

        <footer className="grid gap-5 px-6 pb-6 text-xs leading-[18px] text-muted-foreground lg:flex lg:h-[100px] lg:shrink-0 lg:items-start lg:justify-between lg:px-0 lg:pt-5">
          <p className="lg:hidden">Simple. Personal. Connected.</p>
          <p>© 2026 PChat</p>
          <p className="hidden lg:block">Built for meaningful, everyday connection.</p>
        </footer>
      </div>
    </div>
  );
}
