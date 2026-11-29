"use client";

import { UserPlus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { assignDirectMentorAction, type MentoringActionState } from "@/modules/mentoring/actions";

export type MentorChoice = {
  id: string;
  name: string;
  email: string;
  activeMentees: number;
};

const initialState: MentoringActionState = { status: "idle", message: "" };

export function UnmentoredAssignControls({
  studentId,
  studentName,
  mentors,
  canClaimSelf,
}: {
  studentId: string;
  studentName: string;
  mentors: MentorChoice[];
  canClaimSelf: boolean;
}) {
  const [selectedMentorId, setSelectedMentorId] = useState("");
  const [assignState, assignAction, assignPending] = useActionState(
    assignDirectMentorAction,
    initialState,
  );
  const [claimState, claimAction, claimPending] = useActionState(
    assignDirectMentorAction,
    initialState,
  );

  useEffect(() => {
    if (assignState.status === "error") toast.error(assignState.message);
    if (assignState.status === "success") toast.success(assignState.message);
  }, [assignState]);

  useEffect(() => {
    if (claimState.status === "error") toast.error(claimState.message);
    if (claimState.status === "success") toast.success(claimState.message);
  }, [claimState]);

  const busy = assignPending || claimPending;

  if (!mentors.length) {
    return <small className="mentoring-empty-hint">Sin mentores disponibles</small>;
  }

  return (
    <div className="mentoring-assign-controls">
      {canClaimSelf ? (
        <form action={claimAction}>
          <input name="studentUserId" type="hidden" value={studentId} />
          <input name="mentorUserId" type="hidden" value="self" />
          <button
            className="button button--secondary mentoring-assign-controls__claim"
            disabled={busy}
            title={`Asignarte como mentor de ${studentName}`}
            type="submit"
          >
            <UserPlus aria-hidden="true" size={14} />
            {claimPending ? "Tomando…" : "Tomar"}
          </button>
        </form>
      ) : null}

      <form action={assignAction} className="mentoring-assign-controls__form">
        <input name="studentUserId" type="hidden" value={studentId} />
        <label className="mentoring-assign-controls__select">
          <span className="sr-only">Mentor para {studentName}</span>
          <select
            disabled={busy}
            name="mentorUserId"
            onChange={(event) => setSelectedMentorId(event.target.value)}
            required
            value={selectedMentorId}
          >
            <option disabled value="">
              Elegir mentor…
            </option>
            {mentors.map((mentor) => (
              <option key={mentor.id} value={mentor.id}>
                {mentor.name} · {mentor.activeMentees}{" "}
                {mentor.activeMentees === 1 ? "activo" : "activos"}
              </option>
            ))}
          </select>
        </label>
        <button
          className="button button--primary mentoring-assign-controls__submit"
          disabled={busy || !selectedMentorId}
          type="submit"
        >
          {assignPending ? "Asignando…" : "Asignar"}
        </button>
      </form>
    </div>
  );
}
