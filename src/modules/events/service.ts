import { and, asc, desc, eq, gt, inArray, lt, ne } from "drizzle-orm";

import { db } from "@/db";
import { branches, eventProposalDates, eventProposalMessages, eventProposals, user } from "@/db/schema";
import { resolveBranch } from "@/modules/attendance/service";
import { recordAuditEvent } from "@/modules/audit/service";
import { requirePermission } from "@/modules/authorization/service";
import { enqueueMail } from "@/modules/mail/outbox";
import {
  eventProposalUpdateEmail,
  newEventProposalAdminEmail,
  type EventProposalEmailUpdate,
} from "@/modules/mail/templates";
import { getEnvironment } from "@/shared/env";
import { ResourceNotFoundError } from "@/shared/errors";

import {
  EVENT_STATUS_LABELS,
  canProposerEdit,
  formatEventSlot,
  getEventKind,
  type EventStatus,
} from "./catalog";
import type { ParsedEventProposal, ProposedSlot } from "./validation";

export class EventProposalStateError extends Error {}

type ProposalRow = typeof eventProposals.$inferSelect;
type DateRow = typeof eventProposalDates.$inferSelect;

export type ProposalMessage = {
  id: string;
  kind: "message" | "status";
  body: string;
  fromStaff: boolean;
  authorName: string | null;
  createdAt: Date;
};

export type ProposalDetail = ProposalRow & {
  branchName: string;
  proposerName: string;
  proposerEmail: string;
  dates: DateRow[];
  messages: ProposalMessage[];
};

function proposalUrl(proposalId: string): string {
  const base = getEnvironment().BETTER_AUTH_URL.replace(/\/$/, "");
  return `${base}/galeria/encuentros/${proposalId}`;
}

const EVENT_PROPOSAL_NOTIFICATION_RECIPIENTS = [
  { name: "Laila Cruz", email: "lila280002@gmail.com" },
  { name: "Isabel Robles", email: "isabelroobles@gmail.com" },
  { name: "José Ángel", email: "joseangel.robotics@gmail.com" },
] as const;

function adminProposalUrl(proposalId: string): string {
  const base = getEnvironment().BETTER_AUTH_URL.replace(/\/$/, "");
  return `${base}/admin/encuentros/${proposalId}`;
}

async function loadProposalDetail(proposalId: string): Promise<ProposalDetail | null> {
  const [row] = await db
    .select({
      proposal: eventProposals,
      branchName: branches.name,
      proposerName: user.name,
      proposerEmail: user.email,
    })
    .from(eventProposals)
    .innerJoin(branches, eq(branches.id, eventProposals.branchId))
    .innerJoin(user, eq(user.id, eventProposals.proposerUserId))
    .where(eq(eventProposals.id, proposalId))
    .limit(1);
  if (!row) return null;

  const [dates, messages] = await Promise.all([
    db
      .select()
      .from(eventProposalDates)
      .where(eq(eventProposalDates.proposalId, proposalId))
      .orderBy(asc(eventProposalDates.position)),
    db
      .select({
        id: eventProposalMessages.id,
        kind: eventProposalMessages.kind,
        body: eventProposalMessages.body,
        fromStaff: eventProposalMessages.fromStaff,
        authorName: user.name,
        createdAt: eventProposalMessages.createdAt,
      })
      .from(eventProposalMessages)
      .leftJoin(user, eq(user.id, eventProposalMessages.authorUserId))
      .where(eq(eventProposalMessages.proposalId, proposalId))
      .orderBy(asc(eventProposalMessages.createdAt)),
  ]);

  return {
    ...row.proposal,
    branchName: row.branchName,
    proposerName: row.proposerName,
    proposerEmail: row.proposerEmail,
    dates,
    messages: messages.map((message) => ({
      ...message,
      kind: message.kind === "status" ? "status" : "message",
    })),
  };
}

function slotRows(proposalId: string, slots: readonly ProposedSlot[]) {
  return slots.map((slot, index) => ({
    proposalId,
    position: index + 1,
    startsAt: slot.startsAt,
    endsAt: slot.endsAt,
  }));
}

// ---------------------------------------------------------------------------
// Proposer
// ---------------------------------------------------------------------------

export async function createEventProposal(
  userId: string,
  organizationId: string,
  input: ParsedEventProposal,
): Promise<string> {
  await requirePermission(userId, organizationId, "event:propose");
  const branch = await resolveBranch(organizationId, input.branchSlug);
  const now = new Date();

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(eventProposals)
      .values({
        organizationId,
        branchId: branch.id,
        proposerUserId: userId,
        kind: input.kind,
        title: input.title,
        summary: input.summary,
        format: input.format,
        expectedAttendees: input.expectedAttendees,
        details: input.details,
        needs: input.needs,
        rulesAcceptedAt: now,
        lastActivityAt: now,
      })
      .returning({ id: eventProposals.id });
    if (!created) throw new Error("Event proposal insert did not return an id");

    await tx.insert(eventProposalDates).values(slotRows(created.id, input.slots));
    await tx.insert(eventProposalMessages).values({
      proposalId: created.id,
      authorUserId: userId,
      kind: "status",
      body: "Propuesta enviada al equipo de Iquiti.",
    });
    await recordAuditEvent(tx, {
      actorUserId: userId,
      organizationId,
      eventType: "event_proposal.submitted",
      subjectType: "event_proposal",
      subjectId: created.id,
      metadata: { kind: input.kind },
    });

    const [proposer] = await tx.select({ name: user.name }).from(user).where(eq(user.id, userId));
    const firstSlot = input.slots[0] ? formatEventSlot(input.slots[0].startsAt, input.slots[0].endsAt) : null;
    const firstSlotLabel = firstSlot ? `${firstSlot.date} · ${firstSlot.time}` : null;
    const reviewUrl = adminProposalUrl(created.id);
    const kindLabel = kindName(input.kind);
    for (const recipient of EVENT_PROPOSAL_NOTIFICATION_RECIPIENTS) {
      const mail = newEventProposalAdminEmail(
        recipient.name,
        proposer?.name ?? "Una persona de la comunidad",
        input.title,
        kindLabel,
        branch.name,
        firstSlotLabel,
        reviewUrl,
      );
      await enqueueMail({ kind: "event_proposal", to: recipient.email, ...mail }, tx);
    }

    return created.id;
  });
}

export async function listProposalsForProposer(userId: string) {
  const proposals = await db
    .select({
      id: eventProposals.id,
      title: eventProposals.title,
      kind: eventProposals.kind,
      status: eventProposals.status,
      createdAt: eventProposals.createdAt,
      lastActivityAt: eventProposals.lastActivityAt,
    })
    .from(eventProposals)
    .where(eq(eventProposals.proposerUserId, userId))
    .orderBy(desc(eventProposals.lastActivityAt));

  if (proposals.length === 0) return [];

  const dates = await db
    .select()
    .from(eventProposalDates)
    .where(inArray(eventProposalDates.proposalId, proposals.map((proposal) => proposal.id)))
    .orderBy(asc(eventProposalDates.position));

  return proposals.map((proposal) => {
    const own = dates.filter((date) => date.proposalId === proposal.id);
    return { ...proposal, dates: own, selectedDate: own.find((date) => date.selected) ?? null };
  });
}

export async function getProposalForProposer(userId: string, proposalId: string) {
  const detail = await loadProposalDetail(proposalId);
  if (!detail || detail.proposerUserId !== userId) return null;
  return detail;
}

async function requireOwnedProposal(userId: string, proposalId: string) {
  const [proposal] = await db
    .select()
    .from(eventProposals)
    .where(and(eq(eventProposals.id, proposalId), eq(eventProposals.proposerUserId, userId)))
    .limit(1);
  if (!proposal) throw new ResourceNotFoundError("EventProposal");
  return proposal;
}

export async function addProposerMessage(userId: string, proposalId: string, body: string) {
  const proposal = await requireOwnedProposal(userId, proposalId);
  if (proposal.status === "cancelled") {
    throw new EventProposalStateError("Esta propuesta está cancelada.");
  }
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.insert(eventProposalMessages).values({ proposalId, authorUserId: userId, body });
    await tx.update(eventProposals).set({ lastActivityAt: now }).where(eq(eventProposals.id, proposalId));
  });
}

export async function updateProposalDates(userId: string, proposalId: string, slots: readonly ProposedSlot[]) {
  const proposal = await requireOwnedProposal(userId, proposalId);
  if (!canProposerEdit(proposal.status)) {
    throw new EventProposalStateError("Ya no es posible cambiar las fechas de esta propuesta.");
  }
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx.delete(eventProposalDates).where(eq(eventProposalDates.proposalId, proposalId));
    await tx.insert(eventProposalDates).values(slotRows(proposalId, slots));
    await tx
      .update(eventProposals)
      .set({ status: "submitted", lastActivityAt: now, updatedAt: now })
      .where(eq(eventProposals.id, proposalId));
    await tx.insert(eventProposalMessages).values({
      proposalId,
      authorUserId: userId,
      kind: "status",
      body: "Se actualizaron las fechas propuestas y la propuesta volvió a revisión.",
    });
  });
}

export async function cancelProposal(userId: string, proposalId: string) {
  const proposal = await requireOwnedProposal(userId, proposalId);
  if (proposal.status === "cancelled" || proposal.status === "rejected") {
    throw new EventProposalStateError("Esta propuesta ya está cerrada.");
  }
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(eventProposals)
      .set({ status: "cancelled", lastActivityAt: now, updatedAt: now })
      .where(eq(eventProposals.id, proposalId));
    await tx.update(eventProposalDates).set({ selected: false }).where(eq(eventProposalDates.proposalId, proposalId));
    await tx.insert(eventProposalMessages).values({
      proposalId,
      authorUserId: userId,
      kind: "status",
      body: "La persona que propuso el evento lo canceló.",
    });
  });
}

// ---------------------------------------------------------------------------
// Event administration
// ---------------------------------------------------------------------------

export type AdminProposalFilter = "pendientes" | "ajustes" | "aprobados" | "cerrados" | "todos";

const FILTER_STATUSES: Record<AdminProposalFilter, EventStatus[] | null> = {
  pendientes: ["submitted"],
  ajustes: ["changes_requested"],
  aprobados: ["approved"],
  cerrados: ["rejected", "cancelled"],
  todos: null,
};

export async function listProposalsForAdmin(
  actorUserId: string,
  organizationId: string,
  filter: AdminProposalFilter,
) {
  await requirePermission(actorUserId, organizationId, "event:manage");
  const statuses = FILTER_STATUSES[filter];
  const conditions = [eq(eventProposals.organizationId, organizationId)];
  if (statuses) conditions.push(inArray(eventProposals.status, statuses));

  const proposals = await db
    .select({
      id: eventProposals.id,
      title: eventProposals.title,
      kind: eventProposals.kind,
      status: eventProposals.status,
      expectedAttendees: eventProposals.expectedAttendees,
      createdAt: eventProposals.createdAt,
      lastActivityAt: eventProposals.lastActivityAt,
      proposerName: user.name,
      proposerEmail: user.email,
    })
    .from(eventProposals)
    .innerJoin(user, eq(user.id, eventProposals.proposerUserId))
    .where(and(...conditions))
    .orderBy(desc(eventProposals.lastActivityAt));

  if (proposals.length === 0) return [];
  const ids = proposals.map((proposal) => proposal.id);

  const [dates, lastMessages] = await Promise.all([
    db
      .select()
      .from(eventProposalDates)
      .where(inArray(eventProposalDates.proposalId, ids))
      .orderBy(asc(eventProposalDates.position)),
    db
      .selectDistinctOn([eventProposalMessages.proposalId], {
        proposalId: eventProposalMessages.proposalId,
        fromStaff: eventProposalMessages.fromStaff,
        kind: eventProposalMessages.kind,
      })
      .from(eventProposalMessages)
      .where(inArray(eventProposalMessages.proposalId, ids))
      .orderBy(eventProposalMessages.proposalId, desc(eventProposalMessages.createdAt)),
  ]);

  return proposals.map((proposal) => {
    const own = dates.filter((date) => date.proposalId === proposal.id);
    const last = lastMessages.find((message) => message.proposalId === proposal.id);
    return {
      ...proposal,
      dates: own,
      selectedDate: own.find((date) => date.selected) ?? null,
      awaitingStaffReply: Boolean(last && !last.fromStaff && last.kind === "message"),
    };
  });
}

export async function countPendingProposals(organizationId: string) {
  const rows = await db
    .select({ status: eventProposals.status })
    .from(eventProposals)
    .where(
      and(
        eq(eventProposals.organizationId, organizationId),
        inArray(eventProposals.status, ["submitted", "changes_requested", "approved"]),
      ),
    );
  return {
    submitted: rows.filter((row) => row.status === "submitted").length,
    changesRequested: rows.filter((row) => row.status === "changes_requested").length,
    approved: rows.filter((row) => row.status === "approved").length,
  };
}

export type CalendarSlot = {
  dateId: string;
  proposalId: string;
  title: string;
  kind: string;
  status: EventStatus;
  startsAt: Date;
  endsAt: Date;
  confirmed: boolean;
};

/** Approved events (their confirmed date) and every option still under review, within [from, to). */
export async function listCalendarSlots(
  actorUserId: string,
  organizationId: string,
  from: Date,
  to: Date,
): Promise<CalendarSlot[]> {
  await requirePermission(actorUserId, organizationId, "event:manage");
  const rows = await db
    .select({
      dateId: eventProposalDates.id,
      proposalId: eventProposals.id,
      title: eventProposals.title,
      kind: eventProposals.kind,
      status: eventProposals.status,
      startsAt: eventProposalDates.startsAt,
      endsAt: eventProposalDates.endsAt,
      selected: eventProposalDates.selected,
    })
    .from(eventProposalDates)
    .innerJoin(eventProposals, eq(eventProposals.id, eventProposalDates.proposalId))
    .where(
      and(
        eq(eventProposals.organizationId, organizationId),
        inArray(eventProposals.status, ["submitted", "changes_requested", "approved"]),
        lt(eventProposalDates.startsAt, to),
        gt(eventProposalDates.endsAt, from),
      ),
    )
    .orderBy(asc(eventProposalDates.startsAt));

  return rows
    .filter((row) => row.status !== "approved" || row.selected)
    .map((row) => ({
      dateId: row.dateId,
      proposalId: row.proposalId,
      title: row.title,
      kind: row.kind,
      status: row.status,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      confirmed: row.status === "approved",
    }));
}

export type DateConflict = { proposalId: string; title: string; confirmed: boolean; startsAt: Date; endsAt: Date };

export async function getProposalForAdmin(actorUserId: string, organizationId: string, proposalId: string) {
  await requirePermission(actorUserId, organizationId, "event:manage");
  const detail = await loadProposalDetail(proposalId);
  if (!detail || detail.organizationId !== organizationId) return null;

  const conflictsByDate = new Map<string, DateConflict[]>();
  if (detail.dates.length > 0) {
    const earliest = new Date(Math.min(...detail.dates.map((date) => date.startsAt.getTime())));
    const latest = new Date(Math.max(...detail.dates.map((date) => date.endsAt.getTime())));
    const others = await db
      .select({
        proposalId: eventProposals.id,
        title: eventProposals.title,
        status: eventProposals.status,
        selected: eventProposalDates.selected,
        startsAt: eventProposalDates.startsAt,
        endsAt: eventProposalDates.endsAt,
      })
      .from(eventProposalDates)
      .innerJoin(eventProposals, eq(eventProposals.id, eventProposalDates.proposalId))
      .where(
        and(
          eq(eventProposals.branchId, detail.branchId),
          ne(eventProposals.id, detail.id),
          inArray(eventProposals.status, ["submitted", "changes_requested", "approved"]),
          lt(eventProposalDates.startsAt, latest),
          gt(eventProposalDates.endsAt, earliest),
        ),
      );
    const relevant = others.filter((other) => other.status !== "approved" || other.selected);
    for (const date of detail.dates) {
      conflictsByDate.set(
        date.id,
        relevant
          .filter((other) => other.startsAt < date.endsAt && other.endsAt > date.startsAt)
          .map((other) => ({
            proposalId: other.proposalId,
            title: other.title,
            confirmed: other.status === "approved",
            startsAt: other.startsAt,
            endsAt: other.endsAt,
          })),
      );
    }
  }

  return { ...detail, conflictsByDate };
}

export type ProposalDecision = "approve" | "request_changes" | "reject";

export async function decideProposal(
  actorUserId: string,
  organizationId: string,
  proposalId: string,
  decision: ProposalDecision,
  options: { dateId?: string; note?: string },
) {
  await requirePermission(actorUserId, organizationId, "event:manage");
  const detail = await loadProposalDetail(proposalId);
  if (!detail || detail.organizationId !== organizationId) throw new ResourceNotFoundError("EventProposal");
  if (detail.status === "cancelled") {
    throw new EventProposalStateError("La persona canceló esta propuesta.");
  }

  const note = options.note?.trim() || null;
  if (decision !== "approve" && !note) {
    throw new EventProposalStateError("Explica a la persona qué debe ajustar o por qué no se aprobó.");
  }

  const selectedDate = decision === "approve" ? detail.dates.find((date) => date.id === options.dateId) : undefined;
  if (decision === "approve" && !selectedDate) {
    throw new EventProposalStateError("Elige la fecha que vas a confirmar.");
  }

  const nextStatus: EventStatus =
    decision === "approve" ? "approved" : decision === "request_changes" ? "changes_requested" : "rejected";
  const slotLabel = selectedDate
    ? (() => {
        const slot = formatEventSlot(selectedDate.startsAt, selectedDate.endsAt);
        return `${slot.date}, ${slot.time}`;
      })()
    : null;
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.update(eventProposalDates).set({ selected: false }).where(eq(eventProposalDates.proposalId, proposalId));
    if (selectedDate) {
      await tx.update(eventProposalDates).set({ selected: true }).where(eq(eventProposalDates.id, selectedDate.id));
    }
    await tx
      .update(eventProposals)
      .set({
        status: nextStatus,
        decidedByUserId: actorUserId,
        decidedAt: now,
        lastActivityAt: now,
        updatedAt: now,
      })
      .where(eq(eventProposals.id, proposalId));
    await tx.insert(eventProposalMessages).values({
      proposalId,
      authorUserId: actorUserId,
      fromStaff: true,
      kind: "status",
      body: slotLabel
        ? `${EVENT_STATUS_LABELS[nextStatus]} para el ${slotLabel}.`
        : `Estado actualizado: ${EVENT_STATUS_LABELS[nextStatus]}.`,
      createdAt: now,
    });
    if (note) {
      // now() is fixed per transaction; offset the note so it sorts after the status line.
      await tx.insert(eventProposalMessages).values({
        proposalId,
        authorUserId: actorUserId,
        fromStaff: true,
        body: note,
        createdAt: new Date(now.getTime() + 1),
      });
    }
    await recordAuditEvent(tx, {
      actorUserId,
      organizationId,
      eventType: `event_proposal.${nextStatus}`,
      subjectType: "event_proposal",
      subjectId: proposalId,
      metadata: selectedDate ? { dateId: selectedDate.id } : {},
    });

    const update: EventProposalEmailUpdate =
      nextStatus === "approved"
        ? { type: "approved", slotLabel: slotLabel ?? "" }
        : { type: nextStatus === "changes_requested" ? "changes_requested" : "rejected" };
    const mail = eventProposalUpdateEmail(detail.proposerName, detail.title, update, note, proposalUrl(proposalId));
    await enqueueMail({ kind: "event_proposal", to: detail.proposerEmail, ...mail }, tx);
  });
}

export async function addStaffMessage(
  actorUserId: string,
  organizationId: string,
  proposalId: string,
  body: string,
) {
  await requirePermission(actorUserId, organizationId, "event:manage");
  const detail = await loadProposalDetail(proposalId);
  if (!detail || detail.organizationId !== organizationId) throw new ResourceNotFoundError("EventProposal");
  const now = new Date();

  await db.transaction(async (tx) => {
    await tx.insert(eventProposalMessages).values({ proposalId, authorUserId: actorUserId, fromStaff: true, body });
    await tx.update(eventProposals).set({ lastActivityAt: now }).where(eq(eventProposals.id, proposalId));
    const mail = eventProposalUpdateEmail(
      detail.proposerName,
      detail.title,
      { type: "message" },
      body,
      proposalUrl(proposalId),
    );
    await enqueueMail({ kind: "event_proposal", to: detail.proposerEmail, ...mail }, tx);
  });
}

export function kindName(kind: string): string {
  return getEventKind(kind)?.name ?? kind;
}
