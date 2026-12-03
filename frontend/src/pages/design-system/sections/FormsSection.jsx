import { useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  DatePicker,
  EmailInput,
  FieldMessage,
  FileUpload,
  Input,
  MultiSelect,
  NumberInput,
  PasswordInput,
  RadioGroup,
  SearchInput,
  Select,
  Switch,
  Textarea,
} from '../../../design-system'
import { ShowcasePanel, ShowcaseSection } from '../ui'

const empty = {
  name: '',
  email: '',
  password: '',
  amount: 1,
  query: '',
  department: '',
  skills: [],
  notes: '',
  agree: false,
  plan: 'standard',
  alerts: true,
  start: null,
}

export function FormsSection() {
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState({})
  const [saved, setSaved] = useState(false)

  const set = (key) => (value) => {
    setForm((current) => ({ ...current, [key]: value }))
    setSaved(false)
  }

  const submit = (event) => {
    event.preventDefault()
    const next = {}
    if (!form.name.trim()) next.name = 'Name is required.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) next.email = 'Enter a valid email address.'
    if (form.password.length < 8) next.password = 'Use at least 8 characters.'
    if (!form.department) next.department = 'Choose a department.'
    if (form.skills.length === 0) next.skills = 'Select at least one skill.'
    if (!form.agree) next.agree = 'Confirm this record can be saved.'
    setErrors(next)
    setSaved(Object.keys(next).length === 0)
  }

  return (
    <ShowcaseSection
      id="forms"
      eyebrow="Forms"
      title="Inputs and validation"
      description="Fields share one height, radius, border, and focus ring. Submit the form to see validation, then correct it to see the success message."
    >
      <ShowcasePanel title="Record form">
        <form className="grid gap-5 md:grid-cols-2" onSubmit={submit} noValidate>
          <Input label="Full name" required value={form.name} onChange={(event) => set('name')(event.target.value)} error={errors.name} placeholder="Amina Rahman" />
          <EmailInput label="Email" required value={form.email} onChange={(event) => set('email')(event.target.value)} error={errors.email} placeholder="amina@example.com" />
          <PasswordInput label="Password" required value={form.password} onChange={(event) => set('password')(event.target.value)} error={errors.password} hint="At least 8 characters." />
          <NumberInput label="Headcount" min={1} max={50} value={form.amount} onChange={set('amount')} hint="Between 1 and 50." />
          <div className="md:col-span-2">
            <SearchInput label="Search directory" value={form.query} onChange={(event) => set('query')(event.target.value)} />
          </div>
          <Select
            label="Department"
            required
            value={form.department}
            onChange={set('department')}
            error={errors.department}
            options={[
              { value: 'people', label: 'People' },
              { value: 'finance', label: 'Finance' },
              { value: 'learning', label: 'Learning' },
            ]}
          />
          <MultiSelect
            label="Skills"
            required
            value={form.skills}
            onChange={set('skills')}
            error={errors.skills}
            options={[
              { value: 'payroll', label: 'Payroll' },
              { value: 'recruiting', label: 'Recruiting' },
              { value: 'training', label: 'Training' },
            ]}
          />
          <div className="md:col-span-2">
            <Textarea label="Notes" value={form.notes} onChange={(event) => set('notes')(event.target.value)} placeholder="Context for this record" />
          </div>
          <DatePicker label="Start date" value={form.start} onChange={set('start')} />
          <RadioGroup
            label="Plan"
            name="plan"
            value={form.plan}
            onChange={set('plan')}
            options={[
              { value: 'standard', label: 'Standard', description: 'Core workspace tools.' },
              { value: 'plus', label: 'Plus', description: 'Adds reports and approvals.' },
            ]}
          />
          <div className="flex flex-col gap-4 md:col-span-2">
            <Switch label="Email alerts" description="Send status changes to the owner." checked={form.alerts} onChange={set('alerts')} />
            <div>
              <Checkbox label="I confirm this record is accurate" checked={form.agree} onChange={set('agree')} />
              <FieldMessage error={errors.agree} />
            </div>
          </div>
          <div className="md:col-span-2">
            <FileUpload label="Attachments" hint="Files stay in the browser for this preview." />
          </div>
          {saved ? (
            <div className="md:col-span-2">
              <Alert tone="success" title="Record looks valid">Validation passed. Wire this form to your API when you are ready.</Alert>
            </div>
          ) : null}
          <div className="md:col-span-2">
            <Button type="submit">Validate record</Button>
          </div>
        </form>
      </ShowcasePanel>
    </ShowcaseSection>
  )
}
