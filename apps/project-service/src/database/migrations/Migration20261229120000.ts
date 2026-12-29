import { Migration } from '@mikro-orm/migrations';

/**
 * Gives each project its own private documents. Such rows carry only the
 * project id: their workspace stays null, so no workspace-wide query, including
 * one from an older release, can return them.
 */
export class Migration20261229120000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(
      `alter table "document_folders" add column "project_id" varchar(255) null;`,
    );
    this.addSql(
      `alter table "team_documents" add column "project_id" varchar(255) null;`,
    );
    this.addSql(
      `create index "document_folders_project_id_index" on "document_folders" ("project_id");`,
    );
    this.addSql(
      `create index "team_documents_project_id_folder_id_index" on "team_documents" ("project_id", "folder_id");`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`
      do $$ begin
        if exists (select 1 from "team_documents" where "project_id" is not null)
          or exists (select 1 from "document_folders" where "project_id" is not null) then
          raise exception 'Project documents would become unreachable without project_id';
        end if;
      end $$;
    `);
    this.addSql(`drop index if exists "team_documents_project_id_folder_id_index";`);
    this.addSql(`drop index if exists "document_folders_project_id_index";`);
    this.addSql(`alter table "team_documents" drop column "project_id";`);
    this.addSql(`alter table "document_folders" drop column "project_id";`);
  }
}
