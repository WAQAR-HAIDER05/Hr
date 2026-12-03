import { Caption, Heading, Text } from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

const colours = [
  ['Primary', 'bg-primary', '#2563EB'],
  ['Primary hover', 'bg-primary-hover', '#1D4ED8'],
  ['Primary light', 'bg-primary-light', '#EFF6FF'],
  ['Primary dark', 'bg-primary-dark', '#1E40AF'],
  ['Secondary', 'bg-secondary', '#059669'],
  ['Secondary hover', 'bg-secondary-hover', '#047857'],
  ['Secondary light', 'bg-secondary-light', '#ECFDF5'],
  ['Secondary dark', 'bg-secondary-dark', '#065F46'],
  ['Accent', 'bg-accent', '#7C3AED'],
  ['Accent hover', 'bg-accent-hover', '#6D28D9'],
  ['Accent light', 'bg-accent-light', '#F5F3FF'],
  ['Accent dark', 'bg-accent-dark', '#5B21B6'],
  ['Background', 'bg-background', '#FFFFFF'],
  ['Surface', 'bg-surface', '#F8FAFC'],
  ['Foreground', 'bg-foreground', '#0F172A'],
  ['Muted text', 'bg-muted', '#64748B'],
  ['Border', 'bg-border', '#E2E8F0'],
  ['Disabled', 'bg-disabled', '#94A3B8'],
]

export function FoundationsSection() {
  return (
    <ShowcaseSection
      id="foundations"
      eyebrow="Foundations"
      title="Colour, type, and scale"
      description="Every component reads from these tokens. Blue is the action colour, emerald marks positive states, and violet is reserved for highlights."
    >
      <ShowcasePanel title="Colour">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {colours.map(([name, swatch, hex]) => (
            <div key={name} className="overflow-hidden rounded-lg border border-border">
              <div className={`h-14 ${swatch}`} />
              <div className="px-2.5 py-2">
                <p className="text-xs font-medium text-foreground">{name}</p>
                <p className="text-[11px] text-muted">{hex}</p>
              </div>
            </div>
          ))}
        </div>
      </ShowcasePanel>
      <ShowcasePanel title="Typography">
        <div className="flex flex-col gap-4">
          <Heading level={1}>Heading 1</Heading>
          <Heading level={2}>Heading 2</Heading>
          <Heading level={3}>Heading 3</Heading>
          <Heading level={4}>Heading 4</Heading>
          <Heading level={5}>Heading 5</Heading>
          <Heading level={6}>Heading 6</Heading>
          <Text>Body text uses Inter at 16px with a relaxed line height for reading.</Text>
          <Text size="sm" tone="muted">Small muted text for secondary information.</Text>
          <p className="text-label font-medium">Label / 14px medium</p>
          <Caption>Caption / 12px muted</Caption>
        </div>
      </ShowcasePanel>
      <div className="grid gap-6 lg:grid-cols-3">
        <ShowcasePanel title="Radius">
          <div className="flex flex-wrap items-end gap-3">
            {['rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-2xl'].map((radius) => (
              <div key={radius} className={`size-14 border border-border bg-primary-light ${radius}`} title={radius} />
            ))}
          </div>
        </ShowcasePanel>
        <ShowcasePanel title="Shadow">
          <div className="grid grid-cols-2 gap-3">
            {['shadow-xs', 'shadow-sm', 'shadow-md', 'shadow-lg'].map((shadow) => (
              <div key={shadow} className={`rounded-lg border border-border bg-background px-3 py-6 text-center text-xs text-muted ${shadow}`}>
                {shadow}
              </div>
            ))}
          </div>
        </ShowcasePanel>
        <ShowcasePanel title="Control heights">
          <div className="flex flex-col gap-2">
            <div className="flex h-control-sm items-center rounded-lg bg-primary-light px-3 text-xs text-primary-dark">Small / 32px</div>
            <div className="flex h-control-md items-center rounded-lg bg-primary-light px-3 text-sm text-primary-dark">Medium / 40px</div>
            <div className="flex h-control-lg items-center rounded-lg bg-primary-light px-3 text-sm text-primary-dark">Large / 48px</div>
          </div>
        </ShowcasePanel>
      </div>
    </ShowcaseSection>
  )
}
