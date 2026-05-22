import { SignupForm } from "./signup-form";

export default function SignupPage(): React.ReactElement {
  const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost";

  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Create your workspace</h1>
        <p className="text-sm text-muted-foreground">
          Each company gets its own subdomain. You can change branding later.
        </p>
      </div>
      <SignupForm rootDomain={rootDomain} />
    </section>
  );
}
