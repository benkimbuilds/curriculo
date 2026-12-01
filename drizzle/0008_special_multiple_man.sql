CREATE TABLE "gallery_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"submission_id" uuid NOT NULL,
	"author_user_id" uuid NOT NULL,
	"kind" varchar(24) DEFAULT 'milestone' NOT NULL,
	"title" varchar(160) NOT NULL,
	"body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_updates_kind" CHECK ("gallery_updates"."kind" in ('launch', 'milestone')),
	CONSTRAINT "gallery_updates_title_length" CHECK (char_length(btrim("gallery_updates"."title")) >= 3 and char_length(btrim("gallery_updates"."title")) <= 160),
	CONSTRAINT "gallery_updates_body_length" CHECK ("gallery_updates"."body" is null or char_length(btrim("gallery_updates"."body")) <= 1000)
);
--> statement-breakpoint
ALTER TABLE "gallery_comments" ADD COLUMN "update_id" uuid;--> statement-breakpoint
ALTER TABLE "gallery_updates" ADD CONSTRAINT "gallery_updates_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_updates" ADD CONSTRAINT "gallery_updates_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gallery_updates_submission_idx" ON "gallery_updates" USING btree ("submission_id","created_at");--> statement-breakpoint
ALTER TABLE "gallery_comments" ADD CONSTRAINT "gallery_comments_update_id_gallery_updates_id_fk" FOREIGN KEY ("update_id") REFERENCES "public"."gallery_updates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gallery_comments_update_idx" ON "gallery_comments" USING btree ("update_id","moderation_status","created_at");