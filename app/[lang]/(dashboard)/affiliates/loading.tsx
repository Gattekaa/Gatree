import { AffiliatesPageSkeleton } from "@/components/affiliates/loading";
import { headers } from "next/headers";

export default async function AffiliatesLoading() {
  const locale = (await headers()).get("x-locale");
  return (
    <AffiliatesPageSkeleton
      label={
        locale === "en"
          ? "Loading affiliate drafts…"
          : "Carregando seus rascunhos…"
      }
    />
  );
}
