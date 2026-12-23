"use client";

import { Send } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, type FormEvent } from "react";
import { toast } from "sonner";

type ThreadMessage = {
  id: string;
  kind: "message" | "status";
  body: string;
  fromStaff: boolean;
  authorName: string | null;
  createdAt: Date;
};

type ThreadState = { status: "idle" | "success" | "error"; message: string };

const timeFormatter = new Intl.DateTimeFormat("es-MX", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Mexico_City",
});

export function ProposalThread({
  proposalId,
  messages,
  viewer,
  action,
  closedMessage,
}: {
  proposalId: string;
  messages: readonly ThreadMessage[];
  viewer: "proposer" | "staff";
  action: (state: ThreadState, formData: FormData) => Promise<ThreadState>;
  closedMessage?: string;
}) {
  const [state, formAction, pending] = useActionState<ThreadState, FormData>(action, { status: "idle", message: "" });
  const formRef = useRef<HTMLFormElement>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    if (state.status === "idle" || !state.message) return;
    if (state.status === "success") formRef.current?.reset();
    else toast.error(state.message);
  }, [state]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <div className="proposal-thread">
      <ol className="proposal-thread__list" ref={listRef}>
        {messages.map((message) => {
          if (message.kind === "status") {
            return (
              <li className="proposal-thread__status" key={message.id}>
                <span>{message.body}</span>
                <time dateTime={message.createdAt.toISOString()}>{timeFormatter.format(message.createdAt)}</time>
              </li>
            );
          }
          const own = (viewer === "staff") === message.fromStaff;
          const author = message.fromStaff
            ? `${message.authorName ?? "Equipo"} · Equipo Iquiti`
            : (message.authorName ?? "Estudiante");
          return (
            <li className={`proposal-thread__message${own ? " is-own" : ""}`} key={message.id}>
              <span className="proposal-thread__author">{author}</span>
              <p>{message.body}</p>
              <time dateTime={message.createdAt.toISOString()}>{timeFormatter.format(message.createdAt)}</time>
            </li>
          );
        })}
      </ol>
      {closedMessage ? (
        <p className="proposal-thread__closed">{closedMessage}</p>
      ) : (
        <form className="proposal-thread__form" onSubmit={submit} ref={formRef}>
          <input name="proposalId" type="hidden" value={proposalId} />
          <label className="sr-only" htmlFor={`thread-${proposalId}`}>
            Escribe un mensaje
          </label>
          <textarea
            id={`thread-${proposalId}`}
            maxLength={2000}
            name="body"
            placeholder={viewer === "staff" ? "Escribe a la persona que propuso el evento…" : "Escribe al equipo de Iquiti…"}
            required
            rows={3}
          />
          <button className="button button--primary" disabled={pending} type="submit">
            <Send size={15} /> {pending ? "Enviando…" : "Enviar"}
          </button>
        </form>
      )}
    </div>
  );
}
