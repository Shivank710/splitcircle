import { HandCoins, Lock, Percent, Scale, ShieldCheck } from "lucide-react";

import { BrandLogo } from "@/components/brand/brand-logo";

const features = [
  {
    icon: Percent,
    title: "Split it your way",
    body: "Equally, by exact amounts or by percentage, always adding up to the total.",
  },
  {
    icon: Scale,
    title: "Clear balances",
    body: "See who owes whom in each group, with simple suggestions to settle up.",
  },
  {
    icon: HandCoins,
    title: "Record repayments",
    body: "Note when someone pays you back. SplitCircle never moves real money.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    body: "Only members of a group can see its expenses.",
  },
] as const;

// Fictional, display-only example. Real amounts are integer minor units (Phase 2).
const exampleBalances = [
  { label: "Aisha owes you", amount: "+₹1,250.00", tone: "positive" },
  { label: "You owe Rohan", amount: "−₹480.00", tone: "negative" },
  { label: "Meera is settled up", amount: "₹0.00", tone: "neutral" },
] as const;

const toneClass = {
  positive: "text-positive",
  negative: "text-negative",
  neutral: "text-muted-foreground",
} as const;

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <BrandLogo />
        <span className="rounded-full bg-highlight px-2.5 py-1 text-xs font-semibold text-highlight-foreground">
          Private beta
        </span>
      </header>

      <main className="mx-auto grid w-full max-w-5xl flex-1 content-start gap-10 px-4 pt-6 pb-12 sm:px-6 md:pt-12 lg:grid-cols-2 lg:content-center lg:items-center lg:gap-16">
        <section aria-labelledby="hero-title" className="flex flex-col gap-6">
          <h1
            id="hero-title"
            className="font-heading text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl"
          >
            Shared costs, <span className="text-primary">settled fairly.</span>
          </h1>
          <p className="max-w-prose text-base text-pretty text-muted-foreground sm:text-lg">
            SplitCircle keeps track of who paid, who owes and who has paid back, for
            roommates, couples, friends and trips.
          </p>
          <p className="flex items-center gap-2 text-sm font-medium">
            <Lock className="size-4 text-primary" aria-hidden="true" />
            Invitation-only beta. Sign-in opens soon.
          </p>

          <ul className="grid gap-4 sm:grid-cols-2">
            {features.map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-sm font-semibold">{title}</h2>
                  <p className="text-sm text-muted-foreground">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="example-title"
          className="rounded-2xl border bg-card p-5 text-card-foreground shadow-sm sm:p-6"
        >
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="example-title" className="font-heading text-lg font-semibold">
              Goa weekend
            </h2>
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Example
            </span>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">4 members · INR</p>

          <ul className="mt-5 divide-y">
            {exampleBalances.map(({ label, amount, tone }) => (
              <li key={label} className="flex items-center justify-between gap-4 py-3">
                <span className="text-sm">{label}</span>
                <span className={`font-semibold tabular-nums ${toneClass[tone]}`}>
                  {amount}
                </span>
              </li>
            ))}
          </ul>

          <p className="mt-4 text-xs text-muted-foreground">
            Fictional people and amounts, for illustration only.
          </p>
        </section>
      </main>

      <footer className="border-t">
        <p className="mx-auto w-full max-w-5xl px-4 py-6 text-xs text-muted-foreground sm:px-6">
          SplitCircle records shared expenses and repayments. It does not process
          payments or move real money.
        </p>
      </footer>
    </div>
  );
}
