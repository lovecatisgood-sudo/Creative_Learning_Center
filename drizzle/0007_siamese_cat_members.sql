-- The startup fallback may have created these types before 0007 was recorded.
-- Accept only the exact public enum, including label order. An unexpected
-- definition must abort the transaction before any member data is written.
DO $member_types$
DECLARE
  spec record;
  type_id oid;
  actual text[];
BEGIN
  FOR spec IN
    SELECT * FROM (VALUES
      ('member_token_type', ARRAY['purchase_claim', 'email_verify', 'email_signin']),
      ('member_consent_type', ARRAY['terms', 'privacy', 'marketing']),
      ('member_consent_source', ARRAY['signup', 'staff', 'email_binding'])
    ) AS expected(type_name, labels)
  LOOP
    type_id := to_regtype(format('public.%I', spec.type_name));
    IF type_id IS NULL THEN
      EXECUTE format('CREATE TYPE public.%I AS ENUM (%s)', spec.type_name,
        (SELECT string_agg(quote_literal(label), ', ' ORDER BY pos)
           FROM unnest(spec.labels) WITH ORDINALITY AS items(label, pos)));
    ELSE
      SELECT array_agg(enumlabel::text ORDER BY enumsortorder) INTO actual
        FROM pg_catalog.pg_enum WHERE enumtypid = type_id;
      IF actual IS DISTINCT FROM spec.labels THEN
        RAISE EXCEPTION 'Unexpected definition of public.%', spec.type_name
          USING ERRCODE = '42804';
      END IF;
    END IF;
  END LOOP;
END;
$member_types$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "member_accounts" (
	"id" serial PRIMARY KEY NOT NULL,
	"parent_id" integer NOT NULL,
	"public_uid" text NOT NULL,
	"phone_normalized" text NOT NULL,
	"email_normalized" text,
	"email_verified_at" timestamp with time zone,
	"preferred_language" text DEFAULT 'th' NOT NULL,
	"session_version" integer DEFAULT 1 NOT NULL,
	"last_access_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_accounts_parent_id_unique" UNIQUE("parent_id"),
	CONSTRAINT "member_accounts_public_uid_unique" UNIQUE("public_uid"),
	CONSTRAINT "member_accounts_email_normalized_unique" UNIQUE("email_normalized")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "member_consents" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_account_id" integer NOT NULL,
	"type" "member_consent_type" NOT NULL,
	"policy_version" text NOT NULL,
	"source" "member_consent_source" NOT NULL,
	"admin_id" integer,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "member_uid_aliases" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_account_id" integer NOT NULL,
	"public_uid" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_uid_aliases_public_uid_unique" UNIQUE("public_uid")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "member_access_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"member_account_id" integer NOT NULL,
	"order_id" integer,
	"type" "member_token_type" NOT NULL,
	"token_hash" text NOT NULL,
	"pending_email" text,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_by_admin" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_access_tokens_token_hash_unique" UNIQUE("token_hash")
);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "member_accounts" ADD CONSTRAINT "member_accounts_parent_id_parents_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."parents"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "member_uid_aliases" ADD CONSTRAINT "member_uid_aliases_member_account_id_member_accounts_id_fk" FOREIGN KEY ("member_account_id") REFERENCES "public"."member_accounts"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "member_consents" ADD CONSTRAINT "member_consents_member_account_id_member_accounts_id_fk" FOREIGN KEY ("member_account_id") REFERENCES "public"."member_accounts"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "member_consents" ADD CONSTRAINT "member_consents_admin_id_admins_id_fk" FOREIGN KEY ("admin_id") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "member_access_tokens" ADD CONSTRAINT "member_access_tokens_member_account_id_member_accounts_id_fk" FOREIGN KEY ("member_account_id") REFERENCES "public"."member_accounts"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "member_access_tokens" ADD CONSTRAINT "member_access_tokens_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "member_access_tokens" ADD CONSTRAINT "member_access_tokens_created_by_admin_admins_id_fk" FOREIGN KEY ("created_by_admin") REFERENCES "public"."admins"("id") ON DELETE no action ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "member_access_tokens_member_type_idx" ON "member_access_tokens" ("member_account_id", "type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "member_access_tokens_expiry_idx" ON "member_access_tokens" ("expires_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "member_consents_member_idx" ON "member_consents" ("member_account_id", "accepted_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "member_accounts_phone_idx" ON "member_accounts" ("phone_normalized");--> statement-breakpoint
INSERT INTO "member_accounts" ("parent_id", "public_uid", "phone_normalized", "preferred_language")
SELECT
	p."id",
	'SCM-' || substr(translate(upper(md5('sccc-member-v2:' || p."id"::text)), '01', 'YZ'), 1, 4) || '-' || substr(translate(upper(md5('sccc-member-v2:' || p."id"::text)), '01', 'YZ'), 5, 4) || '-' || substr(translate(upper(md5('sccc-member-v2:' || p."id"::text)), '01', 'YZ'), 9, 4),
	regexp_replace(p."phone", '[^0-9+]', '', 'g'),
	'th'
FROM "parents" p
-- Avoid allocating a new serial ID for every existing parent on each boot.
WHERE NOT EXISTS (SELECT 1 FROM "member_accounts" m WHERE m."parent_id" = p."id")
ON CONFLICT ("parent_id") DO NOTHING;
