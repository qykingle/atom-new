CREATE TABLE "model_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"base_url" text DEFAULT '' NOT NULL,
	"api_key" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
