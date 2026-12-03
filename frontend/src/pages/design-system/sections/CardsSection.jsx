import { useState } from 'react'
import { Bell, BookOpen, CircleCheck, GraduationCap, Users } from 'lucide-react'
import {
  ActionCard,
  AnalyticsCard,
  BarChart,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  InfoCard,
  NotificationCard,
  ProfileCard,
  StatCard,
} from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

export function CardsSection() {
  const [notice, setNotice] = useState(true)

  return (
    <ShowcaseSection
      id="cards"
      eyebrow="Cards"
      title="Surfaces"
      description="Cards keep a white surface, a hairline border, and a light shadow. Use them for statistics, people, explanations, and short actions."
    >
      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Active people" value="1,284" change="+4.2%" hint="vs last month" trend="up" icon={Users} />
        <StatCard label="Open courses" value="36" change="-2 this week" trend="down" icon={GraduationCap} />
        <StatCard label="Approvals" value="18" change="On track" trend="up" icon={CircleCheck} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <ProfileCard
          name="Amina Rahman"
          role="People partner"
          email="amina.rahman@example.com"
          location="London"
          actions={<Button variant="outline" size="sm">View profile</Button>}
        />
        <InfoCard
          icon={BookOpen}
          tone="accent"
          title="Learning path"
          description="Violet is used here as a highlight, not as a second primary action."
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <AnalyticsCard title="Enrolments" description="Last six months" value="842">
          <BarChart
            title="Enrolments by month"
            data={[
              { label: 'Jun', value: 90 },
              { label: 'Jul', value: 120 },
              { label: 'Aug', value: 110 },
              { label: 'Sep', value: 160 },
              { label: 'Oct', value: 150 },
              { label: 'Nov', value: 212 },
            ]}
          />
        </AnalyticsCard>
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Basic card</CardTitle>
              <CardDescription>Compose a header, body, and footer when the content is custom.</CardDescription>
            </CardHeader>
            <CardContent className="pt-3">
              <p className="text-sm leading-6 text-muted">Use this shell for notes, settings groups, and detail panels.</p>
            </CardContent>
            <CardFooter>
              <Button size="sm" variant="outline">Dismiss</Button>
              <Button size="sm">Save</Button>
            </CardFooter>
          </Card>
          <ActionCard
            title="Invite a teammate"
            description="Send a workspace invite. They can join people, learning, or finance."
            action={<Button size="sm">Send invite</Button>}
          />
        </div>
      </div>
      <ShowcasePanel title="Notification card">
        {notice ? (
          <NotificationCard
            tone="success"
            icon={Bell}
            title="Leave request approved"
            description="The balance updates after payroll closes on Friday."
            time="2h ago"
            onDismiss={() => setNotice(false)}
          />
        ) : (
          <Button variant="outline" size="sm" onClick={() => setNotice(true)}>Show notification</Button>
        )}
      </ShowcasePanel>
    </ShowcaseSection>
  )
}
