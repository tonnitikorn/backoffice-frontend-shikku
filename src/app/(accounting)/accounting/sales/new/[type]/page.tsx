"use client";

import { useParams } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { SALES_DOC_LABEL } from "@/lib/acct";
import { SalesEditor } from "../../SalesEditor";
import type { SalesDoc } from "../../types";

export default function NewSalesDocPage() {
  const { type } = useParams<{ type: string }>();
  if (!SALES_DOC_LABEL[type]) return <p className="text-sm text-red-600">ไม่รู้จักประเภทเอกสาร</p>;
  return (
    <>
      <PageHeader title={`สร้าง${SALES_DOC_LABEL[type]}`} />
      <SalesEditor docType={type as SalesDoc["docType"]} />
    </>
  );
}
