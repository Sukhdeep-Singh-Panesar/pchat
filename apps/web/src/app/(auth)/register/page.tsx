import type { Metadata } from "next";

import { AuthEntry } from "../auth-entry";

export const metadata: Metadata = { title: "Create an account | PChat" };

export default function RegisterPage() {
  return <AuthEntry mode="register" />;
}
