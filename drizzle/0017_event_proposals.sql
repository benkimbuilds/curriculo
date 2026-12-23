CREATE TYPE "public"."event_proposal_kind" AS ENUM('puntada', 'trama', 'telar');--> statement-breakpoint
CREATE TYPE "public"."event_proposal_status" AS ENUM('submitted', 'changes_requested', 'approved', 'rejected', 'cancelled');--> statement-breakpoint
CREATE TABLE "event_proposal_dates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"selected" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_proposal_dates_range_valid" CHECK ("event_proposal_dates"."ends_at" > "event_proposal_dates"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "event_proposal_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"author_user_id" uuid,
	"from_staff" boolean DEFAULT false NOT NULL,
	"kind" varchar(20) DEFAULT 'message' NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_proposal_messages_kind" CHECK ("event_proposal_messages"."kind" in ('message', 'status')),
	CONSTRAINT "event_proposal_messages_body_length" CHECK (char_length(btrim("event_proposal_messages"."body")) >= 1 and char_length("event_proposal_messages"."body") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "event_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"branch_id" uuid NOT NULL,
	"proposer_user_id" uuid NOT NULL,
	"kind" "event_proposal_kind" NOT NULL,
	"status" "event_proposal_status" DEFAULT 'submitted' NOT NULL,
	"title" varchar(140) NOT NULL,
	"summary" text NOT NULL,
	"format" varchar(40) NOT NULL,
	"expected_attendees" integer NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"needs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rules_accepted_at" timestamp with time zone NOT NULL,
	"decided_by_user_id" uuid,
	"decided_at" timestamp with time zone,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_proposals_attendees_positive" CHECK ("event_proposals"."expected_attendees" > 0)
);
--> statement-breakpoint
ALTER TABLE "event_proposal_dates" ADD CONSTRAINT "event_proposal_dates_proposal_id_event_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."event_proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_proposal_messages" ADD CONSTRAINT "event_proposal_messages_proposal_id_event_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."event_proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_proposal_messages" ADD CONSTRAINT "event_proposal_messages_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_proposals" ADD CONSTRAINT "event_proposals_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_proposals" ADD CONSTRAINT "event_proposals_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_proposals" ADD CONSTRAINT "event_proposals_proposer_user_id_user_id_fk" FOREIGN KEY ("proposer_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_proposals" ADD CONSTRAINT "event_proposals_decided_by_user_id_user_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_proposal_dates_proposal_idx" ON "event_proposal_dates" USING btree ("proposal_id","position");--> statement-breakpoint
CREATE INDEX "event_proposal_dates_starts_idx" ON "event_proposal_dates" USING btree ("starts_at");--> statement-breakpoint
CREATE UNIQUE INDEX "event_proposal_dates_one_selected" ON "event_proposal_dates" USING btree ("proposal_id") WHERE "event_proposal_dates"."selected" = true;--> statement-breakpoint
CREATE INDEX "event_proposal_messages_proposal_idx" ON "event_proposal_messages" USING btree ("proposal_id","created_at");--> statement-breakpoint
CREATE INDEX "event_proposals_org_status_idx" ON "event_proposals" USING btree ("organization_id","status","last_activity_at");--> statement-breakpoint
CREATE INDEX "event_proposals_proposer_idx" ON "event_proposals" USING btree ("proposer_user_id","created_at");