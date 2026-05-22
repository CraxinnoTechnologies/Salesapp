import { LoginForm } from "./login-form";

export default function LoginPage(): React.ReactElement {
  return (
    <section className="mx-auto flex w-full max-w-md flex-col gap-6 px-6 py-24">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="text-sm text-muted-foreground">
          Welcome back. We&rsquo;ll take you to your workspace.
        </p>
      </div>
      <LoginForm />
    </section>
  );
}
