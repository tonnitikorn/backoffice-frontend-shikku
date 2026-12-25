"use client";

import { SchedulePanel } from "@/components/ShiftSchedule";
import { PageHeader } from "@/components/ui";

export default function SchedulePage() {
  return (
    <>
      <PageHeader title="ตารางกะ" description="รูปแบบกะ และตารางทำงานของพนักงานแต่ละสาขา" />
      <SchedulePanel />
    </>
  );
}
