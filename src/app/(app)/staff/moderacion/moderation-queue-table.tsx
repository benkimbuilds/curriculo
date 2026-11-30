"use client";

import { MessageSquare } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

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

export function ModerationQueueTable({ cases }: { cases: ModerationCaseRecord[] }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const activeCase = activeIndex !== null ? cases[activeIndex] : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeCase && !dialog.open) dialog.showModal();
    if (!activeCase && dialog.open) dialog.close();
  }, [activeCase]);

  const handleClose = useCallback(() => setActiveIndex(null), []);

  // After a decision the resolved case leaves the list, so the next case takes
  // the same index once the server data refreshes. On the last case we close.
  const handleResolved = useCallback(() => {
    router.refresh();
    setActiveIndex((index) =>
      index !== null && index < cases.length - 1 ? index : null,
    );
  }, [router, cases.length]);

  return (
    <>
      <DataTable
        columns={[
          { label: "Contenido reportado" },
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
                  <small>
                    por {item.authorName}
                    {item.cohortName ? ` · ${item.cohortName}` : ""}
                  </small>
                </div>
              </td>
              <td>
                <div className="moderation-reasons-cell">
                  {primaryReason ? (
                    <StatusPill tone={severityTone(REPORT_REASON_SEVERITY[primaryReason])}>
                      {REPORT_REASON_LABELS[primaryReason]}
                    </StatusPill>
                  ) : null}
                  {otherReasons.length ? (
                    <small>+{otherReasons.length} más</small>
                  ) : null}
                  <small>
                    {item.reportCount} {item.reportCount === 1 ? "reporte" : "reportes"}
                  </small>
                </div>
              </td>
              <td>
                <div className="mentoring-status-cell">
                  <StatusPill tone={item.status === "reviewing" ? "warm" : "neutral"}>
                    {item.status === "reviewing" ? "En revisión" : "Sin asignar"}
                  </StatusPill>
                  <small>{item.assignedToName ?? "Nadie lo tiene"}</small>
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
                    onClick={() => setActiveIndex(index)}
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
          {activeCase ? (
            <CaseReviewPanel
              caseData={activeCase}
              key={activeCase.key}
              onClose={handleClose}
              onResolved={handleResolved}
            />
          ) : null}
        </div>
      </dialog>
    </>
  );
}
