# Installation

This project already includes the design system. You do not need a second install to use it here.

## This application

Stack detected in `frontend/`:

- React 19
- Vite 8
- Tailwind CSS 4.3, configured with `@tailwindcss/vite` (no `tailwind.config.js`)
- `lucide-react` for icons

Tokens are registered in CSS:

```css
@import "tailwindcss";
@import "./design-system/tokens/index.css";
@import "./styles/globals.css";
```

Inter is loaded from Google Fonts in `frontend/index.html`. If that request is blocked, the stack falls back to the system sans font.

Run the app:

```bash
cd frontend
npm install
npm run dev
```

Preview the library at `/design-system`. Production check:

```bash
npm run build
npm run lint
```

## Use a component

```jsx
import { Button, Input, ToastProvider, useToast } from '../design-system'

export function Example() {
  const { toast } = useToast()

  return (
    <Button onClick={() => toast({ title: 'Saved', tone: 'success' })}>
      Save
    </Button>
  )
}
```

Wrap the tree in `ToastProvider` once. `src/App.jsx` already does this.

`useToast` throws if it is called outside that provider.

## Copy the library into another app

The library is plain React and Tailwind CSS 4. It does not depend on Vite-specific APIs.

1. Copy these folders into the other app's source directory:
   - `src/design-system`
   - `src/styles/globals.css`
2. Install peers if they are missing:

```bash
npm install react react-dom tailwindcss @tailwindcss/vite lucide-react
```

3. Register the Tailwind Vite plugin (or the Tailwind 4 PostCSS plugin if the app is not on Vite).
4. Import the tokens before your own CSS, after Tailwind:

```css
@import "tailwindcss";
@import "./design-system/tokens/index.css";
@import "./styles/globals.css";
```

5. Add Inter, weights 400, 500, 600, and 700, in the document head.
6. Render `ToastProvider` around any screen that calls `useToast`.

Tailwind 4 scans source files automatically. Keep the components inside the app source so their class names are generated. Do not move the library into a package that Tailwind cannot see unless you add `@source`.

## Tailwind 3

This library is written for Tailwind CSS 4 theme variables (`@theme` in CSS). A Tailwind 3 app would need a `tailwind.config.js` that maps the same colour, radius, shadow, and spacing names. Prefer upgrading that app to Tailwind 4 instead of maintaining two configs.

## Icons

`lucide-react` is installed. Pass an icon component to props such as `leadingIcon` or `icon`:

```jsx
import { Plus } from 'lucide-react'
import { Button, IconButton } from '../design-system'

<Button leadingIcon={Plus}>Add</Button>
<IconButton label="Add" icon={Plus} />
```

`IconButton` requires `label` because the visible content is only an icon.
