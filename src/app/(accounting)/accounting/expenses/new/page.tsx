"use client";

import { PageHeader } from "@/components/ui";
import { ExpenseEditor } from "../ExpenseEditor";

export default function NewExpensePage() {
  return (
    <>
      <PageHeader title="บันทึกค่าใช้จ่าย" />
      <ExpenseEditor />
    </>
  );
}
