# Components

Import from `src/design-system`:

```jsx
import { Button, Input, Card, Table } from '../design-system'
```

Unknown DOM props are forwarded on the underlying element for `Button` and the text fields. Icons are Lucide components, passed as `leadingIcon`, `trailingIcon`, or `icon`.

Class names come from the tokens in [DESIGN-TOKENS.md](./DESIGN-TOKENS.md). Pass `className` to extend a component. Do not restyle it with a new hex colour.

## Buttons

### Button

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| `variant` | `primary` `secondary` `accent` `outline` `ghost` `danger` `success` | `primary` | Success uses the same emerald ramp as secondary |
| `size` | `sm` `md` `lg` | `md` | 32, 40, or 48px |
| `loading` | boolean | `false` | Replaces the label with a spinner and disables the button |
| `disabled` | boolean | `false` | Muted surface, no shadow |
| `iconOnly` | boolean | `false` | Square sizing. Prefer `IconButton` |
| `fullWidth` | boolean | `false` | |
| `leadingIcon` | component | | Lucide icon |
| `trailingIcon` | component | | Lucide icon |
| `type` | string | `button` | |

```jsx
import { Plus } from 'lucide-react'
import { Button } from '../design-system'

<Button leadingIcon={Plus}>New record</Button>
<Button variant="danger" loading>Delete</Button>
<Button variant="outline" disabled>Disabled</Button>
```

### IconButton

Same props as `Button`, plus required `label` (accessible name) and `icon`.

```jsx
<IconButton label="Add record" icon={Plus} variant="outline" />
```

### buttonClasses

Use this when the control has to be a link:

```jsx
<a href="/design-system" className={buttonClasses({ size: 'sm' })}>Design system</a>
```

## Typography

| Component | Props | Notes |
| --- | --- | --- |
| `Heading` | `level` 1–6 | Renders `h1`–`h6` |
| `Text` | `size` `sm` `md` `lg`, `tone` `default` `muted` `primary` `success` `danger`, `as` | Body copy |
| `Label` | label props | 14px medium |
| `Caption` | paragraph props | 12px muted |

```jsx
<Heading level={2}>People</Heading>
<Text tone="muted">128 active records</Text>
<Caption>Updated today</Caption>
```

## Forms

Shared field props: `label`, `hint`, `error`, `success`, `required`, `id`, `disabled`. `error` sets `aria-invalid` and `role="alert"` on the message.

| Component | Extra props |
| --- | --- |
| `Input` | Native input props, `leading`, `trailing` |
| `PasswordInput` | Same as `Input`. Includes a show/hide control |
| `EmailInput` | `type="email"` |
| `NumberInput` | `value`, `onChange` (number or `''`), `min`, `max`, `step` |
| `SearchInput` | Search icon, `type="search"` |
| `Textarea` | `rows` default 4 |
| `Select` | `options` `{ value, label, disabled }[]`, `placeholder`, `value`, `onChange` |
| `MultiSelect` | `options`, `value` string array, `onChange` |
| `Checkbox` | `label`, `description`, `checked`, `onChange(checked)` |
| `RadioGroup` | `name`, `options` `{ value, label, description }[]`, `value`, `onChange` |
| `Switch` | `label`, `description`, `checked`, `onChange(boolean)` |
| `DatePicker` | `value` `Date` or `null`, `onChange`, `placeholder` |
| `FileUpload` | `accept`, `multiple`, `onFiles(File[])` |
| `FieldMessage` | `error`, `hint`, `success` |
| `FormField` | Layout wrapper when you compose a custom control |

```jsx
<Input label="Name" value={name} onChange={(event) => setName(event.target.value)} error={errors.name} required />
<Select label="Team" value={team} onChange={setTeam} options={[{ value: 'people', label: 'People' }]} />
<Switch label="Alerts" checked={alerts} onChange={setAlerts} />
```

## Navigation

### Sidebar

Collapsible application rail.

| Prop | Notes |
| --- | --- |
| `items` | `{ id, label, icon, group, badge }[]`. Defaults to `defaultNavItems` |
| `activeId` | Current item |
| `onSelect(id)` | |
| `collapsed` | Controlled collapsed state |
| `defaultCollapsed` | Uncontrolled initial state |
| `onCollapsedChange` | |
| `title` | Wordmark text |

The footer button collapses and expands the rail.

### TopNavbar

`title`, `subtitle`, `onMenu`, `showSearch`, `searchValue`, `onSearchChange`, `actions`, `user` `{ name, role }`.

### Breadcrumbs

`items`: `{ label, href }[]`. The last item is the current page.

### Tabs

`tabs`: `{ id, label, content }[]`. `value`, `defaultValue`, `onChange`. Arrow keys move between tabs.

### DropdownMenu

`trigger`, `items`, `align` `left` or `right`.

Items: `{ id, label, icon, onSelect, disabled, tone: 'danger' }` or `{ type: 'separator' }`.

### Pagination

`page`, `pageCount`, `onPageChange`.

### MobileNav

`items`, `activeId`, `onSelect`, `title`, `contained`, `children`.

`contained` keeps the drawer inside a preview frame. Without it, the drawer and scrim cover the viewport and lock body scroll.

## Cards

| Component | Props |
| --- | --- |
| `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` | Composition pieces. `className` on each |
| `StatCard` | `label`, `value`, `change`, `trend` `up` or `down`, `hint`, `icon` |
| `ProfileCard` | `name`, `role`, `email`, `location`, `avatar`, `actions` |
| `InfoCard` | `title`, `description`, `icon`, `tone` `primary` `secondary` `accent` |
| `AnalyticsCard` | `title`, `description`, `value`, `children`, `footer` |
| `ActionCard` | `title`, `description`, `action` |
| `NotificationCard` | `title`, `description`, `time`, `tone` `info` `success` `warning` `danger`, `icon`, `onDismiss` |

```jsx
<StatCard label="Active people" value="1,284" change="+4.2%" trend="up" icon={Users} />
```

## Data display

### Table

`columns`, `rows`, `rowKey` default `id`, `sortable`, `caption`, `empty`.

Column: `{ key, header, render(value, row), align: 'right', sortable, sortValue(row) }`.

Click a header to sort ascending, descending, then clear. The header exposes `aria-sort`.

### Badge

`tone`: `neutral` `primary` `secondary` `accent` `success` `warning` `danger`.

### Avatar and AvatarGroup

`Avatar`: `name`, `src`, `alt`, `size` `sm` `md` `lg`, `status` `online` `busy` `away` `offline`.

`AvatarGroup`: `people`, `max`, `size`.

### Progress

`value`, `max`, `label`, `tone` `primary` `secondary` `accent` `danger`, `showValue`.

### Timeline

`items`: `{ id, title, description, time, tone }`.

### EmptyState

`icon`, `title`, `description`, `action`.

### Skeleton, SkeletonText, SkeletonCard

`Skeleton` takes `className`. `SkeletonText` takes `lines`.

## Feedback

### Alert

`tone` `info` `success` `warning` `danger`, `title`, `children`, `onDismiss`. Danger uses `role="alert"`.

### Toast

Wrap the app in `ToastProvider`. Call `useToast()`:

```jsx
const { toast, dismiss } = useToast()
toast({ title: 'Saved', description: 'Draft stored.', tone: 'success', duration: 4000 })
```

`tone` is `info` `success` `warning` `danger`. `duration: 0` keeps the toast until it is dismissed.

### Modal

`open`, `onClose`, `title`, `description`, `children`, `footer`, `size` `sm` `md` `lg`, `closeOnOverlay`.

Closes on Escape and overlay click. Focus is trapped and body scroll is locked.

### ConfirmDialog

`open`, `onClose`, `onConfirm`, `title`, `description`, `confirmLabel`, `cancelLabel`, `tone` `primary` `danger` `success`, `loading`.

### Tooltip

`content`, `placement` `top` `bottom` `left` `right`. Opens on hover and focus. The trigger must be able to receive focus.

### Popover

`trigger`, `title`, `children`, `align` `left` or `right`. Closes on outside click and Escape.

### Spinner

`size` `sm` `md` `lg` `xl`, `label`.

### SuccessState and ErrorState

`title`, `description`, `action`.

## Advanced

### Calendar

`value` date, `onChange(date)`, `month`, `onMonthChange`, `className`. Weeks start on Monday.

### Accordion

`items` `{ id, title, content }[]`, `type` `single` or `multiple`, `defaultOpen`.

### CommandPalette

`open`, `onOpenChange`, `commands`, `placeholder`, `enableShortcut`.

Command: `{ id, label, hint, group, icon, onSelect }`.

Arrow keys move, Enter selects, Escape closes. `enableShortcut` listens for Ctrl+K and Cmd+K. Turn that on for one palette only.

### DragAndDrop

`items`, `onReorder`, `getId`, `renderItem`. Drag a row, or use the up and down buttons.

### Stepper

`steps` `{ label, description }[]`, `current` index, `onStepClick`.

### Charts

`BarChart`, `LineChart`, and `DonutChart` take `data` `{ label, value, color? }[]` and `title`. Colours fall back to primary, secondary, and accent. A visually hidden table exposes the same numbers.

### FileManager

`folders` `{ id, name }[]`, `files` `{ id, folderId, name, meta }[]`.

`sampleLibrary` is the preview data.

### SearchableList

`items` `{ id, title, description, meta }[]`, `placeholder`, `onSelect`, `emptyTitle`, `emptyDescription`.

## Layouts

| Component | Props |
| --- | --- |
| `AppShell` | `sidebar`, `navbar`, `children` |
| `PageHeader` | `title`, `description`, `actions`, `breadcrumbs` |
| `Container` | `size` `sm` `md` `lg` `xl` |

```jsx
<AppShell sidebar={<Sidebar activeId="people" onSelect={setActive} />} navbar={<TopNavbar title="People" />}>
  <PageHeader title="People" description="Directory and roles" />
</AppShell>
```

## Hooks

| Hook | Purpose |
| --- | --- |
| `useDisclosure(initial)` | `open`, `onOpen`, `onClose`, `onToggle`, `setOpen` |
| `useControllableState({ value, defaultValue, onChange })` | Controlled or uncontrolled state |
| `useClickOutside(ref, handler, enabled)` | Close menus |
| `useMediaQuery(query)` | Match a media query |
| `useFocusTrap(active, ref)` | Keep Tab inside a dialog |
| `useScrollLock(locked)` | Stop body scroll while a dialog is open |
| `useToast()` | Requires `ToastProvider` |

## Utilities

`cn(...)` joins class names. `formatDate` and `formatMonth` format dates as `en-GB`. `Portal` renders into `document.body`.
