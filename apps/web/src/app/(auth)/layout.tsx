import Image from "next/image";
import Link from "next/link";

import { ThemeToggle } from "@/components/theme-toggle";

function Brand() {
  return (
    <Link href="/" className="inline-flex w-fit items-center gap-2.5 text-xl font-semibold">
      <span className="grid size-10 shrink-0 place-items-center">
        <Image src="/brand/pchat-light.svg" alt="" width={32} height={32} loading="eager" className="dark:hidden" />
        <Image src="/brand/pchat-dark.svg" alt="" width={32} height={32} loading="eager" className="hidden dark:block" />
      </span>
      PChat
    </Link>
  );
}

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh bg-card lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,11fr)]">
      <aside className="hidden flex-col justify-between gap-12 bg-selected px-10 py-12 lg:flex xl:px-14">
        <Brand />
        <div className="flex flex-col gap-6">
          <p className="text-xs text-primary uppercase">Less noise. More connection.</p>
          <p className="text-4xl leading-11 font-semibold">
            Good conversations<br className="hidden xl:block" /> start with a simple hello.
          </p>
          <p className="text-sm leading-[22px] text-muted-foreground">
            A calm, personal space for the people you want to keep close. No feeds. No distractions.
            Just you and the conversation.
          </p>
          <div className="mt-4 flex flex-col gap-3 text-sm leading-[22px]">
            <p className="self-start rounded-xl bg-card px-4 py-3">Coffee tomorrow? My treat.</p>
            <p className="self-end rounded-xl bg-outgoing px-4 py-3 text-outgoing-foreground">
              You had me at coffee. ☕
            </p>
          </div>
        </div>
        <p className="text-xs leading-[18px] text-muted-foreground">Simple. Personal. Connected.</p>
      </aside>

      <main className="relative mx-auto w-full max-w-md px-6 pb-12 lg:grid lg:max-w-none lg:place-items-center lg:px-10 lg:py-20">
        <header className="-ml-2 flex items-center justify-between pt-7 pb-7 lg:absolute lg:top-6 lg:right-8 lg:m-0 lg:p-0">
          <div className="lg:hidden"><Brand /></div>
          <ThemeToggle />
        </header>
        {children}
      </main>
    </div>
  );
}
