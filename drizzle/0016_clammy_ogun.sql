CREATE TABLE "branches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"slug" varchar(120) NOT NULL,
	"name" varchar(160) NOT NULL,
	"timezone" varchar(64) DEFAULT 'America/Mexico_City' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "branches_org_slug_unique" UNIQUE("organization_id","slug")
);
--> statement-breakpoint
ALTER TABLE "branches" ADD CONSTRAINT "branches_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
INSERT INTO "branches" ("organization_id", "slug", "name")
SELECT "id", 'utopia-elena-poniatowska-amor', 'UTOPÍA Elena Poniatowska Amor'
FROM "organizations"
ON CONFLICT ("organization_id", "slug") DO NOTHING;--> statement-breakpoint
ALTER TABLE "attendance_check_ins" DROP CONSTRAINT "attendance_check_ins_org_date_user_unique";--> statement-breakpoint
ALTER TABLE "daily_attendance_qr" DROP CONSTRAINT "daily_attendance_qr_org_date_unique";--> statement-breakpoint
ALTER TABLE "attendance_check_ins" ADD COLUMN "branch_id" uuid;--> statement-breakpoint
ALTER TABLE "daily_attendance_qr" ADD COLUMN "branch_id" uuid;--> statement-breakpoint
UPDATE "daily_attendance_qr" AS q
SET "branch_id" = b."id"
FROM "branches" AS b
WHERE b."organization_id" = q."organization_id" AND b."slug" = 'utopia-elena-poniatowska-amor' AND q."branch_id" IS NULL;--> statement-breakpoint
UPDATE "attendance_check_ins" AS c
SET "branch_id" = b."id"
FROM "branches" AS b
WHERE b."organization_id" = c."organization_id" AND b."slug" = 'utopia-elena-poniatowska-amor' AND c."branch_id" IS NULL;--> statement-breakpoint
ALTER TABLE "attendance_check_ins" ALTER COLUMN "branch_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_attendance_qr" ALTER COLUMN "branch_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "attendance_check_ins" ADD CONSTRAINT "attendance_check_ins_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendance_qr" ADD CONSTRAINT "daily_attendance_qr_branch_id_branches_id_fk" FOREIGN KEY ("branch_id") REFERENCES "public"."branches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendance_check_ins_branch_date_idx" ON "attendance_check_ins" USING btree ("branch_id","attendance_date");--> statement-breakpoint
ALTER TABLE "attendance_check_ins" ADD CONSTRAINT "attendance_check_ins_branch_date_user_unique" UNIQUE("branch_id","attendance_date","user_id");--> statement-breakpoint
ALTER TABLE "daily_attendance_qr" ADD CONSTRAINT "daily_attendance_qr_branch_date_unique" UNIQUE("branch_id","attendance_date");
