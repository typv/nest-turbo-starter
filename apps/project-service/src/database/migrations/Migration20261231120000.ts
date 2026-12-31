import { Migration } from '@mikro-orm/migrations';

/**
 * Marks the architecture page of a project, at most one each, and stores the
 * drawings of pages. Other pages have no purpose, and nulls never collide.
 */
export class Migration20261231120000 extends Migration {
  override up(): void | Promise<void> {
    this.addSql(`alter table "team_documents" add column "purpose" varchar(255) null;`);
    this.addSql(
      `alter table "team_documents" add constraint "team_documents_project_id_purpose_unique" unique ("project_id", "purpose");`,
    );
    this.addSql(`
      create table "document_drawings" (
        "id" varchar(255) not null,
        "document_id" varchar(255) not null,
        "scene" jsonb not null,
        "version" int not null default 0,
        "updated_by" varchar(255) not null,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        primary key ("id")
      );
    `);
    this.addSql(
      `create index "document_drawings_document_id_index" on "document_drawings" ("document_id");`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop table if exists "document_drawings";`);
    this.addSql(
      `alter table "team_documents" drop constraint if exists "team_documents_project_id_purpose_unique";`,
    );
    this.addSql(`alter table "team_documents" drop column "purpose";`);
  }
}
