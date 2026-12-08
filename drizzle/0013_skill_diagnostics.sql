CREATE TYPE "public"."skill_diagnostic_phase" AS ENUM('baseline', 'final');--> statement-breakpoint
CREATE TYPE "public"."skill_diagnostic_status" AS ENUM('in_progress', 'completed');--> statement-breakpoint
CREATE TABLE "skill_diagnostics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"diagnostic_id" varchar(100) NOT NULL,
	"diagnostic_version" integer NOT NULL,
	"phase" "skill_diagnostic_phase" NOT NULL,
	"status" "skill_diagnostic_status" DEFAULT 'in_progress' NOT NULL,
	"answers" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"results" jsonb,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skill_diagnostic_attempt_unique" UNIQUE("user_id","diagnostic_id","phase"),
	CONSTRAINT "skill_diagnostic_version_positive" CHECK ("skill_diagnostics"."diagnostic_version" > 0),
	CONSTRAINT "skill_diagnostic_completion_valid" CHECK (("skill_diagnostics"."status" = 'completed') = ("skill_diagnostics"."completed_at" is not null and "skill_diagnostics"."results" is not null))
);
--> statement-breakpoint
ALTER TABLE "skill_diagnostics" ADD CONSTRAINT "skill_diagnostics_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;