CREATE TABLE IF NOT EXISTS "chapter_cache" (
	"cache_key" text PRIMARY KEY NOT NULL,
	"extractions" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"model_version" text NOT NULL,
	"access_count" integer DEFAULT 0 NOT NULL,
	"last_accessed" timestamp
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "chapter_cache" ADD CONSTRAINT "chapter_cache_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "user"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
