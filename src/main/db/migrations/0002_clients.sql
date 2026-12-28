CREATE TABLE "client" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"contact_name" text,
	"contact_email" text,
	"contact_phone" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "client_name_lower_unique" ON "client" USING btree (lower("name")) WHERE "client"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "client_deleted_at_index" ON "client" USING btree ("deleted_at");