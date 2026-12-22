CREATE TABLE "attendance_check_ins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"attendance_date" varchar(10) NOT NULL,
	"qr_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"checked_in_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_check_ins_org_date_user_unique" UNIQUE("organization_id","attendance_date","user_id")
);
--> statement-breakpoint
CREATE TABLE "daily_attendance_qr" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"attendance_date" varchar(10) NOT NULL,
	"token" varchar(64) NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_attendance_qr_token_unique" UNIQUE("token"),
	CONSTRAINT "daily_attendance_qr_org_date_unique" UNIQUE("organization_id","attendance_date")
);
--> statement-breakpoint
ALTER TABLE "attendance_check_ins" ADD CONSTRAINT "attendance_check_ins_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_check_ins" ADD CONSTRAINT "attendance_check_ins_qr_id_daily_attendance_qr_id_fk" FOREIGN KEY ("qr_id") REFERENCES "public"."daily_attendance_qr"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_check_ins" ADD CONSTRAINT "attendance_check_ins_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendance_qr" ADD CONSTRAINT "daily_attendance_qr_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_attendance_qr" ADD CONSTRAINT "daily_attendance_qr_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendance_check_ins_org_date_idx" ON "attendance_check_ins" USING btree ("organization_id","attendance_date");