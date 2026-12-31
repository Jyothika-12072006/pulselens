import type { Metadata } from "next";
import { BriefClient } from "@/components/brief-client";

export const metadata: Metadata = {
  title: "Executive Insight Brief",
  robots: { index: false, follow: false },
};

export default async function BriefPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <BriefClient token={token} />;
}
