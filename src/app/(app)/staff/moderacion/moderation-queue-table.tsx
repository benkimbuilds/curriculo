"use client";

import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { DataTable } from "@/components/data-table";
import { StatusPill } from "@/components/ui";
import type { ModerationCaseRecord } from "@/modules/community/moderation-hub";
import {
  REPORT_REASON_LABELS,
  REPORT_REASON_SEVERITY,
} from "@/modules/community/moderation-labels";

import { CaseReviewPanel } from "./case-review-panel";

const dateFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Mexico_City",
});

function severityTone(severity: ModerationCaseRecord["severity"]) {
  if (severity === "high") return "alert" as const;
  if (severity === "medium") return "warm" as const;
  return "neutral" as const;
}

export function ModerationQueueTable({
  cases,
  autoOpenOldest = false,
}: {
  cases: ModerationCaseRecord[];
  autoOpenOldest?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [manualIndex, setManualIndex] = useState<number | null>(null);

  const oldestIndex = cases.reduce(
    (oldest, item, idx) =>
      item.openedAt.getTime() < cases[oldest].openedAt.getTime() ? idx : oldest,
    0,
  );
  const activeIndex =
    manualIndex !== null
      ? manualIndex
      : autoOpenOldest && cases.length > 0
        ? oldestIndex
        : null;
  const activeCase = activeIndex !== null ? cases[activeIndex] : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeCase && !dialog.open) dialog.showModal();
    if (!activeCase && dialog.open) dialog.close();
  }, [activeCase]);

  const clearAutoOpenParam = useCallback(() => {
    if (!searchParams.has("revisar")) return;
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("revisar");
    const qs = nextParams.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const handleClose = useCallback(() => {
    setManualIndex(null);
    clearAutoOpenParam();
  }, [clearAutoOpenParam]);

  const handlePrev = useCallback(() => {
    if (activeIndex === null || activeIndex <= 0) return;
    setManualIndex(activeIndex - 1);
  }, [activeIndex]);

  const handleNext = useCallback(() => {
    if (activeIndex === null || activeIndex >= cases.length - 1) return;
    setManualIndex(activeIndex + 1);
  }, [activeIndex, cases.length]);

  // After a decision the resolved case leaves the list, so the next case takes
  // the same index once the server data refreshes. On the last case we close.
  const handleResolved = useCallback(() => {
    router.refresh();
    if (activeIndex !== null && activeIndex < cases.length - 1) {
      setManualIndex(activeIndex);
    } else {
      setManualIndex(null);
      clearAutoOpenParam();
    }
  }, [activeIndex, cases.length, clearAutoOpenParam, router]);

  return (
    <>
      <DataTable
        columns={[
          { label: "Contenido reportado" },
          { label: "Autor" },
          { label: "Motivos" },
          { label: "Estado" },
          { label: "Primer reporte" },
          {
            className: "data-table__action",
            label: <span className="sr-only">Acciones</span>,
          },
        ]}
      >
        {cases.map((item, index) => {
          const [primaryReason, ...otherReasons] = item.reasons;
          return (
            <tr key={item.key}>
              <td>
                <div className="moderation-subject-cell">
                  <div className="moderation-subject-cell__head">
                    <span className="moderation-type-tag">
                      {item.targetType === "comment" ? (
                        <>
                          <MessageSquare size={12} /> Comentario
                        </>
                      ) : (
                        "Proyecto"
                      )}
                    </span>
                    <Link
                      className="moderation-subject-cell__title"
                      href={`/galeria/${item.submissionId}`}
                    >
                      {item.projectTitle}
                    </Link>
                  </div>
                  {item.commentExcerpt ? (
                    <p className="moderation-subject-cell__excerpt">“{item.commentExcerpt}”</p>
                  ) : null}
                </div>
              </td>
              <td>
                <div className="moderation-author-cell">
                  <span>{item.authorName}</span>
                  {item.cohortName ? <small>{item.cohortName}</small> : null}
                </div>
              </td>
              <td>
                <div className="moderation-inline-cell">
                  {primaryReason ? (
                    <StatusPill tone={severityTone(REPORT_REASON_SEVERITY[primaryReason])}>
                      {REPORT_REASON_LABELS[primaryReason]}
                    </StatusPill>
                  ) : null}
                  <small>
                    {item.reportCount} {item.reportCount === 1 ? "reporte" : "reportes"}
                    {otherReasons.length ? ` · +${otherReasons.length} más` : ""}
                  </small>
                </div>
              </td>
              <td>
                <div className="moderation-inline-cell">
                  <StatusPill tone={item.status === "reviewing" ? "warm" : "neutral"}>
                    {item.status === "reviewing" ? "En revisión" : "Sin asignar"}
                  </StatusPill>
                  {item.assignedToName ? <small>{item.assignedToName}</small> : null}
                </div>
              </td>
              <td>
                <time className="mentoring-muted" dateTime={item.openedAt.toISOString()}>
                  {dateFormatter.format(item.openedAt)}
                </time>
              </td>
              <td className="data-table__action">
                <span className="mentoring-row-actions">
                  <button
                    className="button button--secondary"
                    onClick={() => setManualIndex(index)}
                    type="button"
                  >
                    {item.status === "reviewing" ? "Continuar" : "Revisar"}
                  </button>
                </span>
              </td>
            </tr>
          );
        })}
      </DataTable>

      <dialog
        className="quick-user-modal moderation-case-modal"
        onClose={handleClose}
        ref={dialogRef}
      >
        <div className="quick-user-modal__panel">
          {activeCase && activeIndex !== null ? (
            <CaseReviewPanel
              caseData={activeCase}
              caseIndex={activeIndex}
              key={activeCase.key}
              onClose={handleClose}
              onNext={activeIndex < cases.length - 1 ? handleNext : undefined}
              onPrev={activeIndex > 0 ? handlePrev : undefined}
              onResolved={handleResolved}
              totalCases={cases.length}
            />
          ) : null}
        </div>
      </dialog>
    </>
  );
}
