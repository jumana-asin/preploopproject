import type { Metadata } from "next";
import ForgotPasswordForm from "@/components/ForgotPasswordForm";
import AuthShell from "@/components/AuthShell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Forgot password · PrepLoop",
};

export default function ForgotPasswordPage() {
  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter the email you signed up with and we'll create a secure, single-use reset link."
    >
      <ForgotPasswordForm />
    </AuthShell>
  );
}
