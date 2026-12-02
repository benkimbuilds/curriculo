"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import {
  approvePartnerAction,
  revokePartnerAction,
  submitPartnerAction,
  type PartnerActionState,
} from "@/modules/partners/actions";

const initialState: PartnerActionState = { status: "idle", message: "" };

export function PartnerSubmitButton({ partnerId }: { partnerId: string }) {
  const [state, formAction, pending] = useActionState(submitPartnerAction, initialState);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error") toast.error(state.message);
  }, [state]);
  return (
    <form action={formAction}>
      <input name="partnerId" type="hidden" value={partnerId} />
      <button className="button" disabled={pending} type="submit">
        Enviar a revisión
      </button>
    </form>
  );
}

export function PartnerApproveButton({ partnerId }: { partnerId: string }) {
  const [state, formAction, pending] = useActionState(approvePartnerAction, initialState);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error") toast.error(state.message);
  }, [state]);
  return (
    <form action={formAction}>
      <input name="partnerId" type="hidden" value={partnerId} />
      <button className="button" disabled={pending} type="submit">
        Aprobar
      </button>
    </form>
  );
}

export function PartnerRevokeButton({ partnerId }: { partnerId: string }) {
  const [state, formAction, pending] = useActionState(revokePartnerAction, initialState);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error") toast.error(state.message);
  }, [state]);
  return (
    <form action={formAction}>
      <input name="partnerId" type="hidden" value={partnerId} />
      <button className="button button--danger" disabled={pending} type="submit">
        Revocar
      </button>
    </form>
  );
}
