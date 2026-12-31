import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { registerJsonTool, ToolContext } from './tool-registration.util';

const workspaceId = z.string().describe('Workspace id or slug');
const projectId = z
  .string()
  .optional()
  .describe('For the private documents of a project; omit for those of the workspace');
const name = z.string().max(255);
const icon = z.string().max(16).optional().describe('One emoji');
const content = z.string().max(500_000).describe('The whole page, in Markdown');

export function registerDocumentTools(server: McpServer, ctx: ToolContext): void {
  registerJsonTool(
    server,
    ctx,
    'document_browse',
    {
      description:
        'GET /documents/browse — list the folders, pages and uploaded files in one folder of a workspace or project.',
      inputSchema: {
        workspaceId,
        projectId,
        folderId: z.string().optional().describe('Omit for the top level'),
      },
    },
    (args, client) => client.get('/documents/browse', args),
  );

  registerJsonTool(
    server,
    ctx,
    'document_list_projects',
    {
      description:
        'GET /documents/projects — list the ids of the projects whose documents the authenticated member can open.',
      inputSchema: { workspaceId },
    },
    (args, client) => client.get('/documents/projects', args),
  );

  registerJsonTool(
    server,
    ctx,
    'document_search',
    {
      description:
        'GET /documents/search — find folders and documents of a workspace or project by name; content is not searched.',
      inputSchema: { workspaceId, projectId, q: z.string().describe('Part of the name') },
    },
    (args, client) => client.get('/documents/search', args),
  );

  registerJsonTool(
    server,
    ctx,
    'document_get',
    {
      description:
        'GET /documents/:id — get a document. A page (kind "page") comes with its Markdown content and ' +
        'contentVersion; an uploaded file has details only.',
      inputSchema: { id: z.string().describe('Document id') },
    },
    (args, client) => client.get(`/documents/${encodeURIComponent(args.id)}`),
  );

  registerJsonTool(
    server,
    ctx,
    'document_get_architecture',
    {
      description:
        'GET /documents/architecture — find the page behind the Architecture tab of a project, which describes how ' +
        'the project is deployed. documentId is null when there is none yet; otherwise read it with document_get.',
      inputSchema: { projectId: z.string().describe('Project id') },
    },
    (args, client) => client.get('/documents/architecture', args),
  );

  registerJsonTool(
    server,
    ctx,
    'document_create_architecture',
    {
      description:
        'POST /documents/architecture — create the page behind the Architecture tab of a project. When it exists ' +
        'already, it is returned unchanged with created: false; change it with document_update_content. Draw ' +
        'diagrams as ```mermaid blocks and never include passwords or keys.',
      inputSchema: {
        projectId: z.string().describe('Project id'),
        name,
        content: content.optional(),
      },
    },
    (args, client) => client.post('/documents/architecture', args),
  );

  registerJsonTool(
    server,
    ctx,
    'document_create',
    {
      description: 'POST /documents — create a page.',
      inputSchema: {
        workspaceId,
        projectId,
        folderId: z.string().optional().describe('Omit for the top level'),
        name,
        icon,
        pinned: z.boolean().optional(),
        content: content.optional(),
      },
    },
    (args, client) => client.post('/documents', args),
  );

  registerJsonTool(
    server,
    ctx,
    'document_update',
    {
      description:
        'PATCH /documents/:id — rename, move or pin a page or uploaded file. Use document_update_content for the text.',
      inputSchema: {
        id: z.string().describe('Document id'),
        name: name.optional(),
        icon,
        folderId: z
          .string()
          .nullable()
          .optional()
          .describe('null moves it to the top level'),
        pinned: z.boolean().optional(),
      },
    },
    (args, client) => {
      const { id, ...body } = args;
      return client.patch(`/documents/${encodeURIComponent(id)}`, body);
    },
  );

  registerJsonTool(
    server,
    ctx,
    'document_update_content',
    {
      description:
        'PATCH /documents/:id — replace the whole content of a page; the old content cannot be restored. Read it ' +
        'with document_get first and keep what should stay. Write diagrams as ```mermaid blocks. An ```excalidraw ' +
        'block holds the id of a drawing made by a person: keep every one unchanged, or the update is refused.',
      inputSchema: {
        id: z.string().describe('Document id'),
        content,
        baseContentVersion: z
          .number()
          .int()
          .min(0)
          .describe(
            'contentVersion from document_get; refused if the page changed since',
          ),
      },
    },
    (args, client) => {
      const { id, ...body } = args;
      return client.patch(`/documents/${encodeURIComponent(id)}`, body);
    },
  );

  registerJsonTool(
    server,
    ctx,
    'document_manage_folder',
    {
      description: 'Create a document folder, or rename or move one.',
      inputSchema: z.discriminatedUnion('action', [
        z.object({
          action: z.literal('create'),
          workspaceId,
          projectId,
          parentId: z.string().optional().describe('Omit for the top level'),
          name,
          icon,
        }),
        z.object({
          action: z.literal('update'),
          id: z.string().describe('Folder id'),
          parentId: z
            .string()
            .nullable()
            .optional()
            .describe('null moves it to the top level'),
          name: name.optional(),
          icon,
        }),
      ]),
    },
    (args, client) => {
      const { action, id, ...body } = args;
      return action === 'create'
        ? client.post('/documents/folders', body)
        : client.patch(`/documents/folders/${encodeURIComponent(id)}`, body);
    },
  );
}
