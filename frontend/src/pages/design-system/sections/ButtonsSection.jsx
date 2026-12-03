import { Bell, Plus } from 'lucide-react'
import { Button, IconButton, useToast } from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

const variants = ['primary', 'secondary', 'accent', 'outline', 'ghost', 'danger', 'success']

export function ButtonsSection() {
  const { toast } = useToast()
  const ping = (label) => toast({ title: label, description: 'Button variants share one component.', tone: 'info' })

  return (
    <ShowcaseSection
      id="buttons"
      eyebrow="Actions"
      title="Buttons"
      description="One button component covers the action styles. Solid emerald buttons use the darker emerald steps so white labels stay readable."
    >
      <ShowcasePanel title="Variants">
        <div className="flex flex-wrap gap-3">
          {variants.map((variant) => (
            <Button key={variant} variant={variant} onClick={() => ping(`${variant} button`)}>
              {variant[0].toUpperCase() + variant.slice(1)}
            </Button>
          ))}
        </div>
      </ShowcasePanel>
      <ShowcasePanel title="Sizes, icons, loading, and disabled">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" leadingIcon={Plus}>Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button leadingIcon={Plus}>New record</Button>
            <Button variant="outline" trailingIcon={Bell}>Alerts</Button>
            <IconButton label="Add record" icon={Plus} onClick={() => ping('Icon button')} />
            <IconButton label="Notifications" icon={Bell} variant="outline" />
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
          </div>
        </div>
      </ShowcasePanel>
    </ShowcaseSection>
  )
}
