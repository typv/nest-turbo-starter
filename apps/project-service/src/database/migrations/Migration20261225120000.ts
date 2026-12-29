import { Migration } from '@mikro-orm/migrations';

/**
 * Moves documents from team scope to one folder tree per workspace. Folders of
 * each live team are gathered under a root folder named after that team.
 * Folders of deleted or unscoped teams keep a null workspace: nobody could see
 * them before, and nobody can see them afterwards.
 */
export class Migration20261225120000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`
      alter table "document_folders"
        add column "workspace_id" varchar(255) null,
        add column "parent_id" varchar(255) null,
        add column "creator_id" varchar(255) null,
        add column "updated_at" timestamptz null,
        add column "deleted_at" timestamptz null,
        alter column "team_id" drop not null;
    `);
    this.addSql(`
      alter table "team_documents"
        add column "workspace_id" varchar(255) null,
        add column "kind" varchar(255) not null default 'page',
        add column "content_version" int not null default 0,
        add column "file_key" varchar(255) null,
        add column "content_type" varchar(255) null,
        add column "file_size" int null,
        add column "upload_status" varchar(255) null,
        add column "deleted_at" timestamptz null,
        alter column "folder_id" drop not null;
    `);

    this.addSql(`update "document_folders" set "updated_at" = "created_at";`);
    this.addSql(`alter table "document_folders" alter column "updated_at" set not null;`);
    this.addSql(`
      update "document_folders" f set "workspace_id" = t."workspace_id"
      from "teams" t
      where t."id" = f."team_id" and t."deleted_at" is null and t."workspace_id" is not null;
    `);
    this.addSql(`
      insert into "document_folders"
        ("id", "name", "icon", "team_id", "workspace_id", "parent_id", "created_at", "updated_at")
      select 'teamroot-' || t."id", t."name", '📁', t."id", t."workspace_id", null, now(), now()
      from "teams" t
      where t."deleted_at" is null and t."workspace_id" is not null
        and exists (select 1 from "document_folders" f where f."team_id" = t."id");
    `);
    this.addSql(`
      update "document_folders" set "parent_id" = 'teamroot-' || "team_id"
      where "workspace_id" is not null and "id" <> 'teamroot-' || "team_id";
    `);
    this.addSql(`
      update "team_documents" d set "workspace_id" = f."workspace_id"
      from "document_folders" f
      where f."id" = d."folder_id";
    `);

    this.addSql(
      `create index "document_folders_workspace_id_parent_id_index" on "document_folders" ("workspace_id", "parent_id");`,
    );
    this.addSql(
      `create index "team_documents_workspace_id_folder_id_index" on "team_documents" ("workspace_id", "folder_id");`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`
      do $$ begin
        if exists (select 1 from "team_documents" where "kind" = 'file' or "folder_id" is null)
          or exists (select 1 from "document_folders" where "team_id" is null) then
          raise exception 'Workspace drive data cannot be represented in the team-scoped schema';
        end if;
      end $$;
    `);
    this.addSql(`drop index if exists "document_folders_workspace_id_parent_id_index";`);
    this.addSql(`drop index if exists "team_documents_workspace_id_folder_id_index";`);
    this.addSql(`
      delete from "document_folders" f
      where f."id" = 'teamroot-' || f."team_id"
        and not exists (select 1 from "team_documents" d where d."folder_id" = f."id");
    `);
    this.addSql(`
      alter table "document_folders"
        drop column "workspace_id",
        drop column "parent_id",
        drop column "creator_id",
        drop column "updated_at",
        drop column "deleted_at",
        alter column "team_id" set not null;
    `);
    this.addSql(`
      alter table "team_documents"
        drop column "workspace_id",
        drop column "kind",
        drop column "content_version",
        drop column "file_key",
        drop column "content_type",
        drop column "file_size",
        drop column "upload_status",
        drop column "deleted_at",
        alter column "folder_id" set not null;
    `);
  }
}
