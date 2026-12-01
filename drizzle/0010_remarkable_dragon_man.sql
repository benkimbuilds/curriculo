CREATE TABLE "gallery_bookmarks" (
	"submission_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_bookmarks_pk" PRIMARY KEY("submission_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "gallery_bookmarks" ADD CONSTRAINT "gallery_bookmarks_submission_id_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "public"."submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_bookmarks" ADD CONSTRAINT "gallery_bookmarks_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gallery_bookmarks_user_idx" ON "gallery_bookmarks" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "gallery_bookmarks_submission_idx" ON "gallery_bookmarks" USING btree ("submission_id");