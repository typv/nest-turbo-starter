import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import test from 'node:test';
import { findHardcodedText } from './hardcoded-text';

const ROOT = process.cwd();
const SOURCES = ['app', 'components', 'hooks', 'lib', 'services', 'store'];

/** Files whose text is not part of the translated interface. */
const IGNORED_FILES = [
   /\.test\.tsx?$/,
   /^app\/e2e\//,
   // Has its own dictionaries.
   /^components\/data-table-filter\//,
   // Not used by any page.
   /^components\/common\/settings\/integration(s-data|-logos)\.tsx?$/,
   // Names of the statuses and priorities as the API stores them.
   /^lib\/(workflow-status|priority-catalog)\.tsx$/,
];

/** Names and values that are the same in every language. */
const IGNORED_TEXT = new Set(
   [
      ['Circle', 'Circle API key', 'Claude Code', 'Cursor', 'Codex'],
      ['English', 'Tiếng Việt'],
      // Values stored by the API.
      ['Guest', 'Member', 'Admin', 'Owner', 'Application', 'Joined', 'Not-Joined', '{} (copy)'],
      // Icon ids of projects.
      ['Vault', 'Boxes', 'Layers', 'Shield', 'Folder', 'Layout', 'Code', 'Cpu', 'Zap', 'Globe'],
      ['Database', 'Sparkles', 'Compass'],
      // Default initials of a workspace icon.
      ['Workspace'],
      // Fallback names of sidebar entries, which are shown by their translated key.
      ['Inbox', 'My issues', 'Teams', 'Projects', 'Members'],
   ].flat()
);
const IGNORED_PATTERN = /^(Bearer \{\}|claude mcp )|^group-\[/;

function sourceFiles(directory: string): string[] {
   return readdirSync(join(ROOT, directory), { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => join(directory, file))
      .filter((file) => !IGNORED_FILES.some((pattern) => pattern.test(file)));
}

test('finds visible text and ignores technical strings', () => {
   const code = `
      const Example = ({ mode }) => (
         <div className="flex items-center" title="Open the menu" data-state="Some state">
            Save changes
            {mode === 'Draft mode' ? 'Published' : t('saved')}
            <Item subject="projects" />
         </div>
      );
      toast.error('Could not save');
   `;
   assert.deepEqual(
      findHardcodedText('example.tsx', code).map(({ text }) => text),
      ['Open the menu', 'Save changes', 'Published', 'projects', 'Could not save']
   );
});

test('text shown by the web app comes from messages/', () => {
   const found = SOURCES.flatMap(sourceFiles).flatMap((file) =>
      findHardcodedText(file, readFileSync(join(ROOT, file), 'utf8'))
         .filter(({ text }) => !IGNORED_TEXT.has(text) && !IGNORED_PATTERN.test(text))
         .map(({ line, text }) => `${relative('.', file)}:${line} ${text}`)
   );
   assert.deepEqual(found, []);
});
