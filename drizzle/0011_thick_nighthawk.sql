ALTER TABLE "profiles" ADD COLUMN "linkedin_url" varchar(200);--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "x_handle" varchar(80);--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "instagram_handle" varchar(80);--> statement-breakpoint
ALTER TABLE "profiles" ADD COLUMN "show_social_links" boolean DEFAULT false NOT NULL;