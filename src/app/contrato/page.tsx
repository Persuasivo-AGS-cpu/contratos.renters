import { Suspense } from "react";
import { ContractEngine } from "@/components/generator/ContractEngine";

export default function ContractGeneratorPage() {
  return (
    <Suspense>
      <ContractEngine />
    </Suspense>
  );
}
