CREATE TYPE "public"."assurance_status" AS ENUM('PASS', 'BLOCK', 'UNCERTAIN');--> statement-breakpoint
CREATE TYPE "public"."passport_validity_status" AS ENUM('active', 'invalidated');--> statement-breakpoint
CREATE TABLE "assurance_passports" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"cart_id" uuid,
	"order_preview_id" uuid,
	"overall_status" "assurance_status" NOT NULL,
	"validity_status" "passport_validity_status" DEFAULT 'active' NOT NULL,
	"engine_version" varchar(32) NOT NULL,
	"snapshot_hash" varchar(64) NOT NULL,
	"passport" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "assurance_passports" ADD CONSTRAINT "assurance_passports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assurance_passports" ADD CONSTRAINT "assurance_passports_cart_id_carts_id_fk" FOREIGN KEY ("cart_id") REFERENCES "public"."carts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assurance_passports" ADD CONSTRAINT "assurance_passports_order_preview_id_order_previews_id_fk" FOREIGN KEY ("order_preview_id") REFERENCES "public"."order_previews"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assurance_passports_user_id_idx" ON "assurance_passports" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "assurance_passports_user_cart_created_idx" ON "assurance_passports" USING btree ("user_id","cart_id","created_at");--> statement-breakpoint
CREATE INDEX "assurance_passports_preview_id_idx" ON "assurance_passports" USING btree ("order_preview_id");