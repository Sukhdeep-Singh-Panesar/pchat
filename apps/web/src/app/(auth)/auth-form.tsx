"use client";

import { EyeOff } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ComponentProps, type FormEvent } from "react";

import { ThemedArtwork } from "@/components/themed-artwork";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";

type FieldProps = ComponentProps<typeof Input> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
};

function Field({ name, label, hint, error, type = "text", ...props }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const password = type === "password";
  const description = error ?? hint;
  const descriptionId = `${name}-description`;

  return (
    <div className="grid gap-1.5 lg:gap-2">
      <Label htmlFor={name} className="leading-5">{label}</Label>
      <div className="relative">
        <Input
          {...props}
          id={name}
          name={name}
          type={password && visible ? "text" : type}
          className={`h-11 rounded-md px-3 text-sm/5.5 font-normal md:text-sm/5.5 ${password ? "pr-12" : ""}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={description ? descriptionId : undefined}
          required
        />
        {password && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute inset-y-0 right-0 h-11 w-12 rounded-md"
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            aria-controls={name}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff aria-hidden="true" className="size-6" /> : <ThemedArtwork path="/brand/eye" size={24} />}
          </Button>
        )}
      </div>
      {description && (
        <p id={descriptionId} role={error ? "alert" : undefined} className={`text-xs leading-[18px] ${error ? "text-destructive" : "text-muted-foreground"} ${name === "username" ? "mt-2 lg:mt-0" : ""}`}>
          {description}
        </p>
      )}
    </div>
  );
}

const minimumPasswordLength = 12;

function authErrorMessage(code: string | undefined, register: boolean) {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Check your email address and password and try again.";
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account already uses this email address. Sign in or try a different email.";
    case "DISPLAY_NAME_REQUIRED":
      return "Enter a display name.";
    case "INVALID_USERNAME":
      return "Use letters, numbers, or underscores for your username.";
    case "USERNAME_TAKEN":
      return "This username is taken. Choose another one.";
    case "PASSWORD_TOO_SHORT":
      return `Use at least ${minimumPasswordLength} characters for your password.`;
    case "FAILED_TO_CREATE_USER":
      return "We couldn’t create your account. Try a different username, or try again later.";
    default:
      return register
        ? "We couldn’t create your account. Please try again."
        : "We couldn’t sign you in. Please try again.";
  }
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const register = mode === "register";
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmationError, setConfirmationError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;

    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email")).trim();
    const password = String(fields.get("password"));
    const name = String(fields.get("name") ?? "").trim();
    const username = String(fields.get("username") ?? "").trim().toLowerCase();

    setError("");
    if (register && password !== fields.get("confirmation")) {
      setConfirmationError("Passwords do not match.");
      form.querySelector<HTMLInputElement>("#confirmation")?.focus();
      return;
    }

    submitting.current = true;
    setPending(true);
    let authenticated = false;
    try {
      const result = register
        ? await authClient.signUp.email({ name, username, email, password })
        : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(authErrorMessage(result.error.code, register));
        return;
      }

      window.location.replace("/chat");
      authenticated = true;
    } catch {
      setError("We couldn’t reach PChat. Check your connection and try again.");
    } finally {
      if (!authenticated) {
        submitting.current = false;
        setPending(false);
      }
    }
  }

  return (
    <Card className="w-full max-w-[400px] gap-5 lg:gap-6 overflow-visible rounded-none bg-transparent p-0 ring-0">
      <div className="grid gap-5 lg:gap-2">
        <h1 className="text-[28px] leading-9 font-semibold">
          {register ? "Make yourself at home" : "Welcome back"}
        </h1>
        {register ? (
          <p className="leading-[22px] text-muted-foreground">A name, a username, a place to connect.</p>
        ) : (
          <p className="leading-[22px] text-muted-foreground">
            <span className="lg:hidden">Pick up where you left off.</span>
            <span className="hidden lg:inline">Your conversations are right where you left them.</span>
          </p>
        )}
      </div>
      <form method="post" onSubmit={submit} aria-busy={pending} className={`grid ${register ? "gap-5 lg:gap-6" : "gap-[60px] lg:gap-[68px]"}`}>
        <div className="grid min-w-0 gap-5">
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
          <fieldset disabled={pending} className="grid min-w-0 gap-3.5 lg:gap-4 disabled:opacity-75">
            {register && (
              <>
                <Field name="name" label="Display name" autoComplete="name" pattern={".*\\S.*"} placeholder="Jamie Davis" />
                <Field
                  name="username"
                  label="Username"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  pattern="[A-Za-z0-9_]+"
                  title="Use letters, numbers, or underscores."
                  placeholder="jamiedavis"
                  hint="Use letters, numbers, or underscores."
                />
              </>
            )}
            <Field name="email" label="Email address" type="email" autoComplete={register ? "email" : "username"} placeholder="jamie.davis@gmail.com" />
            <Field
              name="password"
              label="Password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              minLength={register ? minimumPasswordLength : undefined}
              hint={register ? `Use at least ${minimumPasswordLength} characters.` : undefined}
              onChange={() => setConfirmationError("")}
            />
            {register && (
              <Field
                name="confirmation"
                label="Confirm password"
                type="password"
                autoComplete="new-password"
                error={confirmationError}
                onChange={() => setConfirmationError("")}
              />
            )}
          </fieldset>
        </div>
        <Button type="submit" size="lg" disabled={pending} className="h-11 w-full rounded-md border-0 px-4">
          {register ? (pending ? "Creating account…" : "Create account") : (pending ? "Signing in…" : "Sign in")}
        </Button>
      </form>
      <Link href={register ? "/login" : "/register"} className="w-fit leading-5 font-medium text-primary hover:underline">
        {register ? "Already have an account? Sign in" : "New to PChat? Create an account"}
      </Link>
    </Card>
  );
}
