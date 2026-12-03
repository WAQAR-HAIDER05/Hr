# Design tokens

Tokens live in `src/design-system/tokens` and are imported by `src/index.css`. Tailwind CSS 4 turns `@theme` variables into utilities and CSS variables. Components use those utilities (`bg-primary`, `text-muted`, `h-control-md`) instead of raw hex values.

## Colours

Defined in `tokens/colors.css`.

| Token | Utility | Value | Use |
| --- | --- | --- | --- |
| `--color-primary` | `bg-primary`, `text-primary` | `#2563EB` | Main actions, links, focus |
| `--color-primary-hover` | `bg-primary-hover` | `#1D4ED8` | Primary hover |
| `--color-primary-light` | `bg-primary-light` | `#EFF6FF` | Primary tinted surface |
| `--color-primary-dark` | `text-primary-dark` | `#1E40AF` | Primary text on light surfaces |
| `--color-secondary` | `bg-secondary` | `#059669` | Emerald brand colour, charts, indicators |
| `--color-secondary-hover` | `bg-secondary-hover` | `#047857` | Solid emerald buttons (white text passes contrast) |
| `--color-secondary-light` | `bg-secondary-light` | `#ECFDF5` | Success and emerald tint |
| `--color-secondary-dark` | `text-secondary-dark` | `#065F46` | Emerald text and completed steps |
| `--color-accent` | `bg-accent` | `#7C3AED` | Violet highlights |
| `--color-accent-hover` | `bg-accent-hover` | `#6D28D9` | Accent hover |
| `--color-accent-light` | `bg-accent-light` | `#F5F3FF` | Accent tint |
| `--color-accent-dark` | `text-accent-dark` | `#5B21B6` | Accent text on light surfaces |
| `--color-background` | `bg-background` | `#FFFFFF` | Page and card background |
| `--color-surface` | `bg-surface` | `#F8FAFC` | Grouped areas, table head |
| `--color-foreground` | `text-foreground` | `#0F172A` | Primary text |
| `--color-muted` | `text-muted` | `#64748B` | Secondary text |
| `--color-border` | `border-border` | `#E2E8F0` | Borders and dividers |
| `--color-disabled` | `text-disabled` | `#94A3B8` | Disabled labels and placeholders |

Semantic colours sit beside the brand palette:

| Token | Value | Use |
| --- | --- | --- |
| `--color-danger` | `#DC2626` | Destructive actions and errors |
| `--color-danger-hover` | `#B91C1C` | Danger hover |
| `--color-danger-light` | `#FEF2F2` | Error tint |
| `--color-danger-dark` | `#991B1B` | Error text on a light tint |
| `--color-success` | `#059669` | Alias of secondary |
| `--color-warning` | `#B45309` | Warning text |
| `--color-warning-light` | `#FFFBEB` | Warning tint |
| `--color-overlay` | `rgb(15 23 42 / 0.45)` | Modal and drawer scrim |

Each solid brand colour also has a `*-foreground` token (`#FFFFFF`) for text on that fill.

### Contrast

White text on `#2563EB`, `#7C3AED`, and `#DC2626` meets WCAG AA for normal text. White text on emerald `#059669` is about 3.8:1, which is short of 4.5:1. Solid emerald buttons therefore use Secondary Hover `#047857` (about 5.5:1) and move to Secondary Dark `#065F46` on hover. Emerald text on white uses `text-secondary-dark`. Badges use dark text on the light tint.

## Typography

Defined in `tokens/typography.css`. The font is Inter, loaded in `frontend/index.html`.

| Role | Classes |
| --- | --- |
| H1 | `text-4xl sm:text-5xl font-semibold tracking-display` |
| H2 | `text-3xl font-semibold tracking-display` |
| H3 | `text-2xl font-semibold` |
| H4 | `text-xl font-semibold` |
| H5 | `text-lg font-semibold` |
| H6 | `text-base font-semibold` |
| Body | `text-base leading-body` |
| Small | `text-sm leading-6` |
| Label | `text-label font-medium` (14px) |
| Caption | `text-caption text-muted` (12px) |

Weights: `font-regular` 400, `font-medium` 500, `font-semibold` 600, `font-bold` 700.

Use the `Heading`, `Text`, `Label`, and `Caption` components when you want the scale without repeating classes.

## Spacing, radius, and size

Defined in `tokens/spacing.css`.

Breakpoints match the Tailwind defaults:

| Name | Width | Use |
| --- | --- | --- |
| default | under 40rem | Mobile |
| `sm` | 40rem | Large phone / small tablet |
| `md` | 48rem | Tablet |
| `lg` | 64rem | Desktop |
| `xl` | 80rem | Wide desktop |
| `2xl` | 96rem | Extra wide |

Control and layout sizes are spacing tokens, so they work as width, height, padding, and gap:

| Token | Size | Examples |
| --- | --- | --- |
| `--spacing-control-sm` | 2rem / 32px | `h-control-sm` |
| `--spacing-control-md` | 2.5rem / 40px | `h-control-md` |
| `--spacing-control-lg` | 3rem / 48px | `h-control-lg` |
| `--spacing-navbar` | 4rem | `h-navbar` |
| `--spacing-sidebar` | 16.5rem | `w-sidebar` |
| `--spacing-sidebar-collapsed` | 4.5rem | `w-sidebar-collapsed` |

Radius scale: `rounded-sm` 6px, `rounded-md` 8px, `rounded-lg` 12px, `rounded-xl` 16px, `rounded-2xl` 20px. Controls use `rounded-lg`.

## Shadows

Defined in `tokens/shadows.css`. They are soft slate shadows, not heavy drop shadows.

| Utility | Use |
| --- | --- |
| `shadow-xs` | Buttons and inputs |
| `shadow-sm` | Small raised rows |
| `shadow-md` | Menus that need a little lift |
| `shadow-lg` | Dropdowns and toasts |
| `shadow-xl` | Modals |

## Z-index

Defined in `tokens/z-index.css` as plain CSS variables. Use them with an arbitrary utility:

| Variable | Value | Use |
| --- | --- | --- |
| `--ds-z-sticky` | 20 | Top bars |
| `--ds-z-dropdown` | 30 | Menus, popovers, date picker |
| `--ds-z-overlay` | 40 | Scrims |
| `--ds-z-modal` | 50 | Dialogs and drawers |
| `--ds-z-toast` | 60 | Toasts |
| `--ds-z-tooltip` | 70 | Tooltips |
| `--ds-z-command` | 80 | Command palette |

Example: `z-[var(--ds-z-modal)]`.

## Motion

Defined in `tokens/motion.css`.

- Standard easing: `ease-standard` (`cubic-bezier(0.4, 0, 0.2, 1)`)
- Emphasized easing: `ease-emphasized`
- Default duration: 150ms
- `animate-toast-in` and `animate-overlay-in` for feedback

`src/styles/globals.css` shortens animation and transition duration when the user prefers reduced motion.

## Change the theme

Edit the hex value in `tokens/colors.css`. A component that uses `bg-primary` or `var(--color-primary)` picks up the new value on the next build. Keep hover, light, and dark steps in the same family so badges and text stay readable.

To add a token:

```css
@theme {
  --color-brand: #2563eb;
}
```

That creates `bg-brand`, `text-brand`, and `border-brand`. For a value that should not become a utility, declare it on `:root`, as the z-index file does.
