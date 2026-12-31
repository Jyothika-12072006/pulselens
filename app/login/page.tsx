import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Admin sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const { mode } = await searchParams;
  return <AuthForm resetMode={mode === "reset"} />;
}
