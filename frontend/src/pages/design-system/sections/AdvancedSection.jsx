import { useState } from 'react'
import { CalendarDays, Files, LayoutDashboard, Settings } from 'lucide-react'
import {
  Accordion,
  BarChart,
  Button,
  Calendar,
  CommandPalette,
  DonutChart,
  DragAndDrop,
  FileManager,
  LineChart,
  SearchableList,
  Stepper,
} from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

const starterTasks = [
  { id: 'brief', label: 'Write the role brief' },
  { id: 'panel', label: 'Confirm the interview panel' },
  { id: 'offer', label: 'Prepare the offer' },
]

export function AdvancedSection() {
  const [date, setDate] = useState(() => new Date())
  const [step, setStep] = useState(1)
  const [tasks, setTasks] = useState(starterTasks)
  const [palette, setPalette] = useState(false)
  const [picked, setPicked] = useState('No person selected')

  return (
    <ShowcaseSection
      id="advanced"
      eyebrow="Advanced"
      title="Calendars, charts, and tools"
      description="These pieces stay inside the same tokens, so a CRM, ERP, LMS, or school admin can reuse them without a second visual language."
    >
      <div className="grid gap-6 lg:grid-cols-2">
        <ShowcasePanel title="Calendar">
          <Calendar value={date} onChange={setDate} />
          <p className="mt-3 text-sm text-muted">
            Selected: {date.toLocaleDateString('en-GB', { dateStyle: 'full' })}
          </p>
        </ShowcasePanel>
        <ShowcasePanel title="Accordion">
          <Accordion
            items={[
              { id: 'leave', title: 'How does leave approval work?', content: 'Managers approve in the record. Payroll reads the approved balance on Friday.' },
              { id: 'roles', title: 'Who can edit roles?', content: 'Workspace admins can change roles. Everyone else can view the directory.' },
              { id: 'courses', title: 'Where do courses live?', content: 'Learning paths sit in the Courses folder and can be assigned from a person record.' },
            ]}
          />
        </ShowcasePanel>
      </div>
      <ShowcasePanel title="Stepper">
        <Stepper
          current={step}
          onStepClick={setStep}
          steps={[
            { label: 'Details', description: 'Name and team' },
            { label: 'Access', description: 'Role and modules' },
            { label: 'Review', description: 'Confirm and invite' },
          ]}
        />
        <div className="mt-4 flex gap-2">
          <Button variant="outline" size="sm" disabled={step === 0} onClick={() => setStep((value) => Math.max(0, value - 1))}>Back</Button>
          <Button size="sm" disabled={step === 2} onClick={() => setStep((value) => Math.min(2, value + 1))}>Continue</Button>
        </div>
      </ShowcasePanel>
      <div className="grid gap-6 lg:grid-cols-3">
        <ShowcasePanel title="Bar chart">
          <BarChart
            title="Headcount by team"
            data={[
              { label: 'People', value: 42 },
              { label: 'Finance', value: 18 },
              { label: 'Learning', value: 27 },
            ]}
          />
        </ShowcasePanel>
        <ShowcasePanel title="Line chart">
          <LineChart
            title="Weekly active people"
            data={[
              { label: 'W1', value: 80 },
              { label: 'W2', value: 96 },
              { label: 'W3', value: 90 },
              { label: 'W4', value: 120 },
            ]}
          />
        </ShowcasePanel>
        <ShowcasePanel title="Donut chart">
          <DonutChart
            title="Request status"
            data={[
              { label: 'Open', value: 12 },
              { label: 'Approved', value: 30 },
              { label: 'Blocked', value: 4 },
            ]}
          />
        </ShowcasePanel>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <ShowcasePanel title="Drag and drop">
          <DragAndDrop items={tasks} onReorder={setTasks} />
        </ShowcasePanel>
        <ShowcasePanel title="Command palette">
          <Button variant="outline" onClick={() => setPalette(true)}>Open command palette</Button>
          <p className="mt-3 text-sm text-muted">The page header also opens this pattern with Ctrl+K or Cmd+K.</p>
          <CommandPalette
            open={palette}
            onOpenChange={setPalette}
            commands={[
              { id: 'home', label: 'Go to dashboard', group: 'Navigate', icon: LayoutDashboard, onSelect: () => {} },
              { id: 'files', label: 'Open files', group: 'Navigate', icon: Files, onSelect: () => {} },
              { id: 'calendar', label: 'Open calendar', group: 'Navigate', icon: CalendarDays, onSelect: () => {} },
              { id: 'settings', label: 'Workspace settings', group: 'Account', icon: Settings, hint: 'Admins only', onSelect: () => {} },
            ]}
          />
        </ShowcasePanel>
      </div>
      <ShowcasePanel title="File manager">
        <FileManager />
      </ShowcasePanel>
      <ShowcasePanel title="Searchable list">
        <SearchableList
          onSelect={(item) => setPicked(item.title)}
          items={[
            { id: 'amina', title: 'Amina Rahman', description: 'People partner', meta: 'London' },
            { id: 'noah', title: 'Noah Blake', description: 'Learning lead', meta: 'Manchester' },
            { id: 'priya', title: 'Priya Shah', description: 'Finance manager', meta: 'Leeds' },
            { id: 'leo', title: 'Leo Martins', description: 'School coordinator', meta: 'Bristol' },
          ]}
        />
        <p className="mt-3 text-sm text-muted">{picked}</p>
      </ShowcasePanel>
    </ShowcaseSection>
  )
}
