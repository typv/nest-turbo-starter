# Project architecture pages

The **Architecture** tab of a project holds one page that describes how the project is deployed: servers, services, databases, domains and the way a release gets there. The first person to open the tab creates the page from a template.

It is a page of the project's private documents, so the same people can open it: the project lead, project members, and workspace owners and admins. It also shows up in the **Documents** tab, where it can be renamed but not moved to a folder or to the trash.

**Do not put passwords or keys on the page.** Say where they are kept.

## Tables, diagrams and drawings

Type `/` in any page of the Documents or Architecture tab.

| Block | Use it for | Stored as |
|---|---|---|
| Table | Lists of components, servers or owners | Markdown table |
| Mermaid diagram | Diagrams that change often, or that an agent keeps up to date | A `mermaid` code block in the page |
| Excalidraw drawing | Diagrams that need a layout of your own | A row in `document_drawings`; the page has an `excalidraw` code block with its id |

- **Mermaid:** a mistake in the code is reported below the diagram with its line number, and the last correct diagram stays visible.
- **Excalidraw:** a drawing holds at most 1,000,000 characters of data and no images. New text uses the Nunito font, because the hand-drawn font has no Vietnamese letters. The drawing tools are in English: Excalidraw's Vietnamese translation is not complete enough to be switched on. When two people change the same drawing, whoever saves last can keep their version as a separate drawing.
- **Library** in the drawing window holds ready-made shapes: Software Architecture, System Design Components, Architecture diagram components, Software Logos and AWS Architecture Icons. Click one to place it. Shapes that you add yourself are gone when the window closes.
- A drawing belongs to its page. Its block shows "not found" when copied to another page. Drawings are deleted when their page is deleted permanently.
- The page shrinks a wide diagram to its own width. Click the diagram, or **Enlarge** above it, to see it in full size.
- Diagrams and drawings are shown as images, so scripts and links inside them do not run.

## Export

**Export** at the top of the architecture page saves the whole page:

| Choice | Result |
|---|---|
| PDF | Opens the print window of the browser; choose "Save as PDF" there |
| Web page | One `.html` file with the pictures inside |
| Markdown with pictures | A `.zip` with the page, and every drawing as `.svg` and `.excalidraw`; a plain `.md` file when the page has no drawings. Mermaid diagrams stay as code |

**Download** above a diagram saves that diagram as PNG, SVG, or the file to edit it again (`.mmd` or `.excalidraw`). Exported pictures always have light colors.

## Agents

Through `mcp-server`, an agent uses `document_get_architecture`, `document_create_architecture`, `document_get` and `document_update_content`. For example:

> Read this repository and its deploy scripts, then update the architecture page of the project "Circle": keep the drawings, and draw the deployment as a Mermaid diagram.

`document_update_content` replaces the whole page. The API refuses text that leaves out a drawing of the page and names the missing ids. Only the web editor can remove a drawing, by sending `allowDrawingRemoval`.

The Lark assistant can read the page, but not change its text.
