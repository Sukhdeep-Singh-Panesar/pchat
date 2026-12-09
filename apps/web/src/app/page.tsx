import { ThemeToggle } from "@/components/theme-toggle";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-wrap items-start justify-between gap-6 px-6 py-10 sm:px-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">PChat</h1>
        <p className="mt-2 text-sm text-muted-foreground">Private messaging</p>
      </div>
      <ThemeToggle />
    </main>
  );
}
