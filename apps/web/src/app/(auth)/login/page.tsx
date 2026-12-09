import type { Metadata } from "next";

import { AuthEntry } from "../auth-entry";

export const metadata: Metadata = { title: "Sign in | PChat" };

export default function LoginPage() {
  return <AuthEntry mode="login" />;
}
