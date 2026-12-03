# New HR design system

A reusable Tailwind CSS component library for white, enterprise interfaces. Blue is the action colour, emerald marks positive states, and violet is used for highlights.

Use it in this app, or copy `src/design-system` and `src/styles/globals.css` into another Vite or React project that runs Tailwind CSS 4.

## What you get

- Centralised tokens for colour, type, spacing, radius, shadow, motion, and z-index
- Buttons, forms, navigation, cards, data display, feedback, and advanced components
- Layouts for an application shell, page header, and container
- A live preview at `/design-system`

## Principles

- White backgrounds, with surface grey only for grouped areas
- One control height, radius, and focus ring
- Subtle borders and shadows
- Colour is reserved for status and action
- Keyboard access, labels, and contrast are part of the component, not an afterthought
- Desktop, tablet, and mobile layouts

## Start here

1. [INSTALLATION.md](./INSTALLATION.md) for setup in this app and in another app
2. [DESIGN-TOKENS.md](./DESIGN-TOKENS.md) for the theme
3. [COMPONENTS.md](./COMPONENTS.md) for props and examples

## Preview

With the frontend dev server running:

```bash
cd frontend
npm run dev
```

Open [http://localhost:5181/design-system](http://localhost:5181/design-system).

The home page at `/` still checks `/api/health` and links to the preview.

## Import

```jsx
import { Button, Input, Card, PageHeader } from './design-system'
```

From a file in `src/pages` or `src/components`, adjust the relative path, or add an alias later if the app grows one.

## Add a component

1. Create the component under `src/design-system/components/<group>/`.
2. Style it with token utilities (`bg-primary`, `border-border`, `h-control-md`). Do not hardcode a new hex colour.
3. Export it from that group's `index.js`. The root `src/design-system/index.js` already re-exports each group.
4. Add a live example on `src/pages/design-system`.
5. Document the props in `COMPONENTS.md`.

## Customise the theme

Edit the files in `src/design-system/tokens`. Components consume the generated utilities and CSS variables, so a token change updates the library. See [DESIGN-TOKENS.md](./DESIGN-TOKENS.md).
