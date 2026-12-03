import { Users } from 'lucide-react'
import {
  Avatar,
  AvatarGroup,
  Badge,
  Button,
  EmptyState,
  Progress,
  Skeleton,
  SkeletonCard,
  SkeletonText,
  Table,
  Timeline,
} from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

const rows = [
  { id: '1', name: 'Amina Rahman', team: 'People', status: 'Active', score: 92 },
  { id: '2', name: 'Noah Blake', team: 'Learning', status: 'Review', score: 74 },
  { id: '3', name: 'Priya Shah', team: 'Finance', status: 'Active', score: 88 },
  { id: '4', name: 'Leo Martins', team: 'People', status: 'Away', score: 61 },
]

const toneFor = {
  Active: 'success',
  Review: 'warning',
  Away: 'neutral',
}

export function DataSection() {
  return (
    <ShowcaseSection
      id="data"
      eyebrow="Data display"
      title="Tables, status, and loading"
      description="Sort the table by clicking a column. Badges, avatars, progress, timelines, empty states, and skeletons cover the rest of a data-heavy screen."
    >
      <ShowcasePanel title="Sortable table" className="p-0">
        <Table
          sortable
          caption="People directory"
          rows={rows}
          columns={[
            { key: 'name', header: 'Name', render: (value) => <span className="font-medium">{value}</span> },
            { key: 'team', header: 'Team' },
            {
              key: 'status',
              header: 'Status',
              render: (value) => <Badge tone={toneFor[value]}>{value}</Badge>,
            },
            { key: 'score', header: 'Score', align: 'right' },
          ]}
        />
      </ShowcasePanel>
      <div className="grid gap-6 lg:grid-cols-2">
        <ShowcasePanel title="Badges and avatars">
          <div className="flex flex-wrap gap-2">
            <Badge tone="primary">Primary</Badge>
            <Badge tone="secondary">Emerald</Badge>
            <Badge tone="accent">Violet</Badge>
            <Badge tone="success">Success</Badge>
            <Badge tone="warning">Warning</Badge>
            <Badge tone="danger">Danger</Badge>
            <Badge>Neutral</Badge>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-4">
            <Avatar name="Amina Rahman" status="online" />
            <Avatar name="Noah Blake" size="lg" status="busy" />
            <AvatarGroup
              people={[
                { name: 'Amina Rahman' },
                { name: 'Noah Blake' },
                { name: 'Priya Shah' },
                { name: 'Leo Martins' },
                { name: 'Sara Iqbal' },
              ]}
            />
          </div>
        </ShowcasePanel>
        <ShowcasePanel title="Progress">
          <div className="flex flex-col gap-4">
            <Progress label="Onboarding" value={72} />
            <Progress label="Course completion" value={46} tone="accent" />
            <Progress label="Payroll checks" value={100} tone="secondary" />
          </div>
        </ShowcasePanel>
        <ShowcasePanel title="Timeline">
          <Timeline
            items={[
              { title: 'Record created', time: '09:10', description: 'Imported from the people directory.', tone: 'primary' },
              { title: 'Manager approved', time: '11:40', description: 'Approval is ready for payroll.', tone: 'secondary' },
              { title: 'Training assigned', time: '14:05', description: 'Security course due next Friday.', tone: 'accent' },
            ]}
          />
        </ShowcasePanel>
        <ShowcasePanel title="Empty state">
          <EmptyState
            icon={Users}
            title="No people yet"
            description="Add a person or import a directory to start the workspace."
            action={<Button size="sm">Add person</Button>}
          />
        </ShowcasePanel>
      </div>
      <ShowcasePanel title="Skeleton loaders">
        <div className="grid gap-4 md:grid-cols-2">
          <SkeletonCard />
          <div className="flex flex-col gap-3">
            <Skeleton className="h-8 w-40" />
            <SkeletonText lines={4} />
          </div>
        </div>
      </ShowcasePanel>
    </ShowcaseSection>
  )
}
