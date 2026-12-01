CREATE TABLE "gallery_comment_likes" (
	"comment_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_comment_likes_pk" PRIMARY KEY("comment_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "gallery_update_likes" (
	"update_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_update_likes_pk" PRIMARY KEY("update_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "gallery_comment_likes" ADD CONSTRAINT "gallery_comment_likes_comment_id_gallery_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."gallery_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_comment_likes" ADD CONSTRAINT "gallery_comment_likes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_update_likes" ADD CONSTRAINT "gallery_update_likes_update_id_gallery_updates_id_fk" FOREIGN KEY ("update_id") REFERENCES "public"."gallery_updates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_update_likes" ADD CONSTRAINT "gallery_update_likes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gallery_comment_likes_comment_idx" ON "gallery_comment_likes" USING btree ("comment_id");--> statement-breakpoint
CREATE INDEX "gallery_update_likes_update_idx" ON "gallery_update_likes" USING btree ("update_id");