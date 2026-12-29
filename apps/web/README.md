# Circle

<br />
<a href="https://vercel.com/oss">
  <img alt="Vercel OSS Program" src="https://vercel.com/oss/program-badge.svg" />
</a>

<br />
<br />

Project management interface inspired by Linear. Built with Next.js and shadcn/ui, this application allows tracking of issues, projects and teams with a modern, responsive UI.

> The BaseUI code is available on [Square UI Pro](https://pro.lndevui.com/templates/circle-baseui).

## 🛠️ Technologies

- **Framework**: [Next.js](https://nextjs.org/)
- **Langage**: [TypeScript](https://www.typescriptlang.org/)
- **UI Components**: [shadcn/ui](https://ui.shadcn.com/)
- **Styling**: [Tailwind CSS](https://tailwindcss.com/)

### 📦 Installation

```shell
git clone https://github.com/ln-dev7/circle.git
cd circle
```

### Install dependencies

```shell
pnpm install
```

### Start the development server

```shell
pnpm dev
```

## 🌐 Languages

The interface is available in English (default) and Vietnamese. The choice is stored in the `locale` cookie; URLs do not change. Text written by the backend (issue history, notifications, API errors, emails) and workspace data are not translated.

To add text to a screen:

1. Add the same key to `messages/en/<area>.json` and `messages/vi/<area>.json`.
2. Read it with `const t = useTranslations('<area>')` from `use-intl` in a client component, or `await getTranslator('<area>')` from `i18n/server.ts` in a server component. Stores use `storeText`.
3. Format dates with `useFormatters()` and money with `useCostFormatters()` from `i18n/use-formatters.ts`.
4. Run `pnpm test`. It fails when a key or placeholder is missing in one language, or when text is hardcoded in a component.

## Star History

<a href="https://www.star-history.com/#ln-dev7/circle&Date">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=ln-dev7/circle&type=Date&theme=dark" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=ln-dev7/circle&type=Date" />
   <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=ln-dev7/circle&type=Date" />
 </picture>
</a>
