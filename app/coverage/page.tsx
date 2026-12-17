import { notFound } from "next/navigation";
import { CoverageDemo } from "../../components/coverage";

export default function Page() {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) notFound();
  return <CoverageDemo />;
}
