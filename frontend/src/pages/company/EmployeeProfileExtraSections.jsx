import { Alert, DatePicker, Input, Select } from '../../design-system'
import { api, openAuthenticatedFile } from '../../lib/api'
import { countryOptions } from '../../lib/countries'
import { parseISODate } from '../../lib/attendance'
import {
  ageFromDate,
  buildFamilyMedicalRows,
  COVER_OPTIONS,
  CUSTODY_FIELDS,
  CUSTODY_OPTIONS,
  DEGREE_OPTIONS,
  dependentRelationshipLabel,
  DOC_FIELD_LABELS,
  formatJod,
  LIFE_CLASS_OPTIONS,
  MED_CLASS_OPTIONS,
  normalizeDependents,
  RELIGION_OPTIONS,
  salaryTotals,
  socialSecurityCalc,
  YES_NO_OPTIONS,
} from './employeeProfileExtras'
import {
  calculateIncomeTaxPreview,
  TAX_MONTH_OPTIONS,
  TAX_YEAR_OPTIONS,
  TAXPAYER_STATUS_OPTIONS,
} from './incomeTaxCalc'

function asDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  return parseISODate(String(value))
}

function LockFields({ locked, children, className = '' }) {
  return (
    <fieldset disabled={locked} className={`m-0 min-w-0 border-0 p-0 ${className}`.trim()}>
      {children}
    </fieldset>
  )
}

function DocFileField({
  label,
  saved,
  pendingFile,
  busy,
  onPick,
  onClear,
  onView,
  readOnly = false,
}) {
  const displayName = pendingFile?.name || saved?.name || ''
  const canView = Boolean(saved?.url) && !pendingFile

  return (
    <div className="rounded-lg border border-border px-3 py-3">
      <p className="text-sm font-medium text-foreground">{label}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {!readOnly ? (
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium text-foreground hover:bg-surface">
            {busy ? 'Uploading…' : displayName ? 'Replace file' : 'Choose file'}
            <input
              type="file"
              accept=".pdf,image/*,.png,.jpg,.jpeg,.webp,.gif"
              className="hidden"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) onPick(file)
                event.target.value = ''
              }}
            />
          </label>
        ) : null}
        {displayName ? (
          <>
            <span className="text-xs text-muted">
              {displayName}
              {pendingFile ? ' · pending save' : ''}
            </span>
            {canView ? (
              <button type="button" className="text-xs text-primary" onClick={onView} disabled={busy}>
                View
              </button>
            ) : null}
            {!readOnly ? (
              <button type="button" className="text-xs text-danger" onClick={onClear} disabled={busy}>
                Remove
              </button>
            ) : null}
          </>
        ) : (
          <span className="text-xs text-muted">No file selected</span>
        )}
      </div>
      {!readOnly ? <p className="mt-1 text-xs text-muted">PDF or image · max 8 MB</p> : null}
    </div>
  )
}

export function EmployeeProfileExtraSections({
  section,
  form,
  setForm,
  update,
  clearErrors,
  errFor,
  employeeId,
  pendingDocs,
  setPendingDocs,
  onDocumentsUpdated,
  setDocError,
  readOnly = false,
}) {
  const nationalityOptions = countryOptions()
  const familyRows = buildFamilyMedicalRows(form)
  const ss = socialSecurityCalc(form)
  const isExpat = form.employeeType === 'expat'

  async function handleDocPick(slot, file) {
    if (readOnly) return
    clearErrors()
    if (setDocError) setDocError('')
    if (employeeId) {
      setPendingDocs((current) => ({ ...current, [slot]: null }))
      try {
        const body = new FormData()
        body.append('file', file)
        const data = await api(`/api/employees/${employeeId}/documents/${slot}`, { method: 'POST', body })
        if (onDocumentsUpdated) onDocumentsUpdated(data.employee)
      } catch (err) {
        if (setDocError) setDocError(err.message || 'Upload failed')
      }
      return
    }
    setPendingDocs((current) => ({ ...current, [slot]: file }))
  }

  async function handleDocClear(slot) {
    if (readOnly) return
    clearErrors()
    if (setDocError) setDocError('')
    setPendingDocs((current) => ({ ...current, [slot]: null }))
    if (employeeId && form.documents?.[slot]?.url) {
      try {
        const data = await api(`/api/employees/${employeeId}/documents/${slot}`, { method: 'DELETE' })
        if (onDocumentsUpdated) onDocumentsUpdated(data.employee)
      } catch (err) {
        if (setDocError) setDocError(err.message || 'Could not remove document')
      }
      return
    }
    setForm((current) => ({
      ...current,
      documents: { ...current.documents, [slot]: null },
    }))
  }

  function setCustody(key, value) {
    clearErrors()
    setForm((current) => ({
      ...current,
      custodies: { ...current.custodies, [key]: value },
    }))
  }

  function setFamilyMedical(key, patch) {
    clearErrors()
    setForm((current) => {
      const rows = buildFamilyMedicalRows(current)
      const next = rows.map((row) => (row.key === key ? { ...row, ...patch } : row))
      return { ...current, familyMedical: next }
    })
  }

  if (section === 'contact') {
    return (
      <LockFields locked={readOnly} className="flex flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="Mobile number" value={form.mobileNumber} onChange={update('mobileNumber')} />
          <Input label="Emergency contact number" value={form.emergencyNumber} onChange={update('emergencyNumber')} />
          <Input
            label="Emergency number belongs to"
            value={form.emergencyBelongsTo}
            onChange={update('emergencyBelongsTo')}
          />
          <Input label="Address" value={form.address} onChange={update('address')} />
          <Input label="City" value={form.city} onChange={update('city')} />
          <Input label="Area" value={form.area} onChange={update('area')} />
          <Input label="Street" value={form.street} onChange={update('street')} />
          <Input label="Building" value={form.building} onChange={update('building')} />
          <Input label="Apartment" value={form.apartment} onChange={update('apartment')} />
          <Input label="Postal code" value={form.postalCode} onChange={update('postalCode')} />
          <Input label="P.O. Box" value={form.poBox} onChange={update('poBox')} />
        </div>
        <p className="text-xs text-muted">Place of birth is on Personal Information.</p>
      </LockFields>
    )
  }

  if (section === 'government') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Mother first name (Arabic)"
          dir="rtl"
          value={form.motherFirstName}
          onChange={update('motherFirstName')}
        />
        <Input
          label="Mother family name (Arabic)"
          dir="rtl"
          value={form.motherFamilyName}
          onChange={update('motherFamilyName')}
        />
        <Input
          label="No criminal record number"
          value={form.noCriminalRecordNumber}
          onChange={update('noCriminalRecordNumber')}
        />
        <DatePicker
          label="No criminal record date"
          value={asDate(form.noCriminalRecordDate)}
          onChange={(value) => {
            clearErrors()
            setForm((current) => ({
              ...current,
              noCriminalRecordDate: value,
            }))
          }}
        />
        <Select
          label="Religion"
          value={form.religion}
          onChange={(value) => setForm((current) => ({ ...current, religion: value }))}
          options={RELIGION_OPTIONS}
          placeholder="Select"
        />
        <Input label="National ID" value={form.nationalId} onChange={update('nationalId')} />
        <Input label="Passport number" value={form.passportNumber} onChange={update('passportNumber')} />
        <DatePicker
          label="Passport issue date"
          value={asDate(form.passportIssueDate)}
          onChange={(value) => {
            clearErrors()
            setForm((current) => ({ ...current, passportIssueDate: value }))
          }}
        />
        <DatePicker
          label="Passport expiry date"
          value={asDate(form.passportExpiryDate)}
          onChange={(value) => {
            clearErrors()
            setForm((current) => ({ ...current, passportExpiryDate: value }))
          }}
        />
        <Input
          label="Social security number"
          value={form.socialSecurityNumber}
          onChange={update('socialSecurityNumber')}
          hint="Used on Social Security"
        />
        <Input
          label="Tax number"
          value={form.taxNumber}
          onChange={update('taxNumber')}
          hint="Used on Income Tax"
        />
        <Input
          label="Ministry of Labor number"
          value={form.ministryOfLaborNumber}
          onChange={update('ministryOfLaborNumber')}
        />
      </LockFields>
    )
  }

  if (section === 'education') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Degree"
          value={form.degree}
          onChange={(value) => setForm((current) => ({ ...current, degree: value }))}
          options={DEGREE_OPTIONS}
          placeholder="Select degree"
        />
        <Input label="Institute name" value={form.instituteName} onChange={update('instituteName')} />
        <Select
          label="Country"
          value={form.educationCountry}
          onChange={(value) => setForm((current) => ({ ...current, educationCountry: value }))}
          options={nationalityOptions}
          placeholder="Select country"
        />
        <Input label="Graduation year" value={form.graduationYear} onChange={update('graduationYear')} />
        <Input label="Specialization" value={form.specialization} onChange={update('specialization')} />
      </LockFields>
    )
  }

  if (section === 'bank') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <Input label="Bank" value={form.bankName} onChange={update('bankName')} />
        <Input label="Branch" value={form.bankBranch} onChange={update('bankBranch')} />
        <Input label="IBAN" value={form.iban} onChange={update('iban')} />
        <Input label="Account number" value={form.accountNumber} onChange={update('accountNumber')} />
      </LockFields>
    )
  }

  if (section === 'custodies') {
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        {CUSTODY_FIELDS.map((item) => (
          <Select
            key={item.key}
            label={item.label}
            value={form.custodies?.[item.key] || 'not_assigned'}
            onChange={(value) => setCustody(item.key, value)}
            options={CUSTODY_OPTIONS}
          />
        ))}
      </LockFields>
    )
  }

  if (section === 'insurance') {
    return (
      <LockFields locked={readOnly} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div data-field="lifeInsuranceCovered">
            <Select
              label="Life insurance covered"
              value={form.lifeInsuranceCovered}
              onChange={(value) => {
                clearErrors()
                setForm((current) => ({
                  ...current,
                  lifeInsuranceCovered: value,
                  lifeInsuranceClass: value === 'yes' ? current.lifeInsuranceClass : '',
                }))
              }}
              options={YES_NO_OPTIONS}
              placeholder="Select"
              error={errFor('lifeInsuranceCovered')}
            />
          </div>
          {form.lifeInsuranceCovered === 'yes' ? (
            <div data-field="lifeInsuranceClass">
              <Select
                label="Life insurance class"
                value={form.lifeInsuranceClass}
                onChange={(value) => {
                  clearErrors()
                  setForm((current) => ({ ...current, lifeInsuranceClass: value }))
                }}
                options={LIFE_CLASS_OPTIONS}
                placeholder="Select class"
                error={errFor('lifeInsuranceClass')}
              />
            </div>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div data-field="medicalInsuranceCovered">
            <Select
              label="Employee medical insurance"
              value={form.medicalInsuranceCovered}
              onChange={(value) => {
                clearErrors()
                setForm((current) => ({
                  ...current,
                  medicalInsuranceCovered: value,
                  medicalInsuranceClass: value === 'yes' ? current.medicalInsuranceClass : '',
                  medicalCompanyCoverage: value === 'yes' ? current.medicalCompanyCoverage : '',
                }))
              }}
              options={YES_NO_OPTIONS}
              placeholder="Select"
              error={errFor('medicalInsuranceCovered')}
            />
          </div>
          {form.medicalInsuranceCovered === 'yes' ? (
            <>
              <div data-field="medicalInsuranceClass">
                <Select
                  label="Medical insurance class"
                  value={form.medicalInsuranceClass}
                  onChange={(value) => {
                    clearErrors()
                    setForm((current) => ({ ...current, medicalInsuranceClass: value }))
                  }}
                  options={MED_CLASS_OPTIONS}
                  placeholder="Select class"
                  error={errFor('medicalInsuranceClass')}
                />
              </div>
              <div data-field="medicalCompanyCoverage">
                <Select
                  label="Company coverage %"
                  value={form.medicalCompanyCoverage}
                  onChange={(value) => {
                    clearErrors()
                    setForm((current) => ({ ...current, medicalCompanyCoverage: value }))
                  }}
                  options={COVER_OPTIONS}
                  placeholder="Select %"
                  error={errFor('medicalCompanyCoverage')}
                />
              </div>
              <Input
                label="Medical insurance number"
                value={form.medicalInsuranceNumber}
                onChange={update('medicalInsuranceNumber')}
              />
            </>
          ) : null}
        </div>
        <Alert tone="info">
          Medical insurance card upload is on Employee Documents.
        </Alert>
        {form.maritalStatus === 'married' ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium text-foreground">Family medical insurance</p>
            {!familyRows.length ? (
              <p className="text-sm text-muted">Add spouse / dependents on Family Information first.</p>
            ) : (
              familyRows.map((row) => (
                <div key={row.key} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium text-foreground">{row.name}</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Select
                      label="Covered"
                      value={row.covered}
                      onChange={(value) => setFamilyMedical(row.key, {
                        covered: value,
                        class: value === 'yes' ? row.class : '',
                        companyCoverage: value === 'yes' ? row.companyCoverage : '',
                      })}
                      options={YES_NO_OPTIONS}
                      placeholder="Select"
                    />
                    {row.covered === 'yes' ? (
                      <>
                        <Select
                          label="Class"
                          value={row.class}
                          onChange={(value) => setFamilyMedical(row.key, { class: value })}
                          options={MED_CLASS_OPTIONS}
                          placeholder="Select"
                        />
                        <Select
                          label="Company %"
                          value={row.companyCoverage}
                          onChange={(value) => setFamilyMedical(row.key, { companyCoverage: value })}
                          options={COVER_OPTIONS}
                          placeholder="Select"
                        />
                      </>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">Family medical options appear when marital status is Married.</p>
        )}
      </LockFields>
    )
  }

  if (section === 'vacation') {
    return (
      <LockFields locked={readOnly}>
        <div data-field="vacationEntitlement">
          <Select
            label="Vacation entitlement"
            value={form.vacationEntitlement}
            onChange={(value) => {
              clearErrors()
              setForm((current) => ({ ...current, vacationEntitlement: value }))
            }}
            options={[
              { value: '14', label: '14 days' },
              { value: '21', label: '21 days' },
            ]}
            placeholder="Select days"
            hint="< 5 years → 14 · ≥ 5 years or managers → 21 (manual select)"
            error={errFor('vacationEntitlement')}
          />
        </div>
      </LockFields>
    )
  }

  if (section === 'social') {
    const income = salaryTotals(form)
    return (
      <LockFields locked={readOnly} className="flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label="Social security number"
            value={form.socialSecurityNumber}
            readOnly
            hint="From Government Information"
          />
          {form.maritalStatus === 'married' ? (
            <Input
              label="Spouse social security number"
              value={form.spouseSocialSecurityNumber}
              readOnly
              hint="From Family Information"
            />
          ) : null}
        </div>
        <div className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
          <p className="font-medium text-foreground">Contribution basis</p>
          <p className="mt-2 text-muted">Basic monthly salary: {formatJod(ss.basic)}</p>
          <p className="text-muted">
            Applicable fixed allowances (transport + housing + education): {formatJod(ss.eligibleAllowances)}
          </p>
          <p className="text-xs text-muted mt-1">
            Mobile allowance ({formatJod(income.mobile)}) is excluded until SS eligibility is confirmed by the client.
          </p>
          <p className="mt-2 text-muted">Total applicable monthly wage: {formatJod(ss.applicable)}</p>
          <p className="text-muted">Maximum applicable wage: {formatJod(ss.maxWage)}</p>
          <p className="text-foreground">Capped applicable wage: <b>{formatJod(ss.capped)}</b></p>
        </div>
        <div className="rounded-lg border border-border bg-surface px-4 py-3 text-sm">
          <p className="font-medium text-foreground">Monthly contributions</p>
          <p className="mt-2 text-muted">Employee contribution rate: {(ss.employeeRate * 100).toFixed(1)}%</p>
          <p className="text-foreground">Employee monthly contribution: <b>{formatJod(ss.employeeShare)}</b></p>
          <p className="mt-2 text-muted">Company contribution rate: {(ss.companyRate * 100).toFixed(2)}%</p>
          <p className="text-foreground">Company monthly contribution: <b>{formatJod(ss.companyShare)}</b></p>
          <p className="mt-2 text-foreground">Total monthly contribution: <b>{formatJod(ss.totalContribution)}</b></p>
          <p className="mt-2 text-xs text-muted">
            Values update automatically from Employment & Contract salary and allowances.
          </p>
        </div>
      </LockFields>
    )
  }

  if (section === 'incomeTax') {
    const income = salaryTotals(form)
    const otherAllowances = Math.max(0, Number(form.otherFixedAllowances) || 0)
    const totalFixedAllowances = income.totalAllowances + otherAllowances
    const totalFixedMonthlyIncome = income.basic + totalFixedAllowances
    const dependents = normalizeDependents(form.dependents)
      .map((dep, index) => ({ ...dep, index }))
      .filter((dep) => dep.name)
    const employeeName = [
      form.firstName,
      form.secondName,
      form.thirdName,
      form.familyName,
    ].filter(Boolean).join(' ') || '—'
    const spouseName = [
      form.spouseFirstName,
      form.spouseMiddleName,
      form.spouseFamilyName,
    ].filter(Boolean).join(' ') || form.spouseName || '—'
    const workingLabel = form.spouseEmployed === 'yes'
      ? 'Working'
      : form.spouseEmployed === 'no'
        ? 'Not Working'
        : '—'
    const expenseLimit = form.taxpayerStatus === 'supporter' ? 2000 : 1000
    const preview = form.taxpayerStatus
      ? calculateIncomeTaxPreview({
        taxYearKey: form.taxYearKey || '2026-12',
        taxpayerStatus: form.taxpayerStatus,
        months: Number(form.taxMonths) || 12,
        basicMonthlySalary: income.basic,
        transportationAllowance: income.transport,
        housingAllowance: income.housing,
        mobileAllowance: income.mobile,
        educationAllowance: income.education,
        otherFixedAllowances: otherAllowances,
        additionalEarnings: Number(form.taxAdditionalEarnings) || 0,
        spouseWorkingStatus: form.spouseEmployed,
        claimAdditionalExemptions: form.claimAdditionalExemptions || 'no',
        eligibleExpenseAmount: Number(form.eligibleExpenseAmount) || 0,
      })
      : null
    const calc = preview?.value || null

    return (
      <LockFields locked={readOnly} className="flex flex-col gap-4">
        <div className="rounded-lg border border-border p-4">
          <p className="text-sm font-medium text-foreground">1. Taxpayer information</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Input label="Employee name" value={employeeName} readOnly />
            <Input label="Employee ID" value={form.employeeCode || '—'} readOnly />
            <Input
              label="Income tax number"
              value={form.taxNumber || '—'}
              readOnly
              hint="From Government Information"
            />
            <Select
              label="Tax year / policy"
              value={form.taxYearKey || '2026-12'}
              onChange={(value) => setForm((current) => ({ ...current, taxYearKey: value }))}
              options={TAX_YEAR_OPTIONS}
            />
            <Select
              label="Taxpayer status"
              value={form.taxpayerStatus || ''}
              onChange={(value) => setForm((current) => ({ ...current, taxpayerStatus: value }))}
              options={TAXPAYER_STATUS_OPTIONS}
              placeholder="Select status"
              hint="Must be selected manually"
            />
            <Select
              label="Calculation period (months)"
              value={String(form.taxMonths || '12')}
              onChange={(value) => setForm((current) => ({ ...current, taxMonths: value }))}
              options={TAX_MONTH_OPTIONS}
            />
          </div>
        </div>

        <div className="rounded-lg border border-border p-4">
          <p className="text-sm font-medium text-foreground">2. Income details</p>
          <p className="mt-1 text-xs text-muted">Fetched from Employment & Contract · edit salary there.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Input label="Basic monthly salary" value={formatJod(income.basic)} readOnly />
            <Input label="Transportation allowance" value={formatJod(income.transport)} readOnly />
            <Input label="Housing allowance" value={formatJod(income.housing)} readOnly />
            <Input label="Mobile allowance" value={formatJod(income.mobile)} readOnly />
            <Input label="Education allowance" value={formatJod(income.education)} readOnly />
            {otherAllowances > 0 ? (
              <Input label="Other fixed allowances" value={formatJod(otherAllowances)} readOnly />
            ) : null}
            <Input label="Total fixed monthly allowances" value={formatJod(totalFixedAllowances)} readOnly />
            <Input label="Total fixed monthly income" value={formatJod(totalFixedMonthlyIncome)} readOnly />
            <Input
              label="Additional earnings for the period (JOD)"
              type="number"
              min="0"
              step="0.01"
              value={form.taxAdditionalEarnings}
              onChange={update('taxAdditionalEarnings')}
              hint="Bonuses / incentives / rewards · does not change fixed salary or Social Security"
            />
          </div>
        </div>

        <div className="rounded-lg border border-border p-4">
          <p className="text-sm font-medium text-foreground">3. Family information</p>
          <p className="mt-1 text-xs text-muted">
            Fetched from Family Information · spouse working status drives spouse exemption · children do not affect tax
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Input
              label="Marital status"
              value={form.maritalStatus === 'married' ? 'Married' : form.maritalStatus === 'single' ? 'Single' : '—'}
              readOnly
            />
            {form.maritalStatus === 'married' ? (
              <>
                <Input label="Spouse name" value={spouseName} readOnly />
                <Input
                  label="Spouse gender"
                  value={form.spouseGender === 'male' ? 'Male' : form.spouseGender === 'female' ? 'Female' : '—'}
                  readOnly
                />
                <Input
                  label="Spouse relationship"
                  value={form.spouseRelationship === 'husband' ? 'Husband' : form.spouseRelationship === 'wife' ? 'Wife' : '—'}
                  readOnly
                />
                <Input
                  label="Spouse working status"
                  value={workingLabel}
                  readOnly
                  hint="From Family Information · Supporter + Not Working = 9,000 JOD spouse exemption"
                />
                <Input
                  label="Spouse date of birth"
                  value={
                    form.spouseDateOfBirth
                      ? (form.spouseDateOfBirth instanceof Date
                        ? form.spouseDateOfBirth.toLocaleDateString('en-GB')
                        : String(form.spouseDateOfBirth).slice(0, 10))
                      : '—'
                  }
                  readOnly
                />
                <Input label="Spouse age" value={ageFromDate(form.spouseDateOfBirth) || '—'} readOnly />
              </>
            ) : null}
            <Input label="Number of dependents" value={String(dependents.length)} readOnly />
          </div>
          <div className="mt-3 rounded-lg bg-surface px-3 py-3">
            <p className="text-sm font-medium text-foreground">Dependents</p>
            <p className="mt-1 text-xs text-muted">Shown for reference only · no children tax exemption in this policy.</p>
            {!dependents.length ? (
              <p className="mt-2 text-sm text-muted">No dependents on Family Information.</p>
            ) : (
              <ul className="mt-2 flex flex-col gap-2 text-sm">
                {dependents.map((dep) => (
                  <li key={`tax-dep-${dep.index}`} className="rounded-lg border border-border bg-background px-3 py-2">
                    <span className="font-medium text-foreground">{dep.name}</span>
                    <span className="text-muted">
                      {' · '}
                      {dependentRelationshipLabel(dep.relationship)}
                      {' · '}
                      {dep.gender === 'male' ? 'Male' : dep.gender === 'female' ? 'Female' : '—'}
                      {' · Age '}
                      {ageFromDate(dep.dateOfBirth) || '—'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-border p-4">
          <p className="text-sm font-medium text-foreground">4. Tax exemptions</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Select
              label="Claim additional exemptions"
              value={form.claimAdditionalExemptions || ''}
              onChange={(value) => setForm((current) => ({ ...current, claimAdditionalExemptions: value }))}
              options={YES_NO_OPTIONS}
              placeholder="Select"
              hint="Medical, education, rent, housing loan interest, murabaha"
            />
            {form.claimAdditionalExemptions === 'yes' ? (
              <Input
                label="Eligible expense amount (JOD)"
                type="number"
                min="0"
                step="0.01"
                value={form.eligibleExpenseAmount}
                onChange={update('eligibleExpenseAmount')}
              />
            ) : (
              <Input
                label="Eligible expense amount (JOD)"
                value="0.00 JOD"
                readOnly
                hint="Set Claim additional exemptions to Yes to enter an amount"
              />
            )}
            <Input
              label="Maximum allowed expense exemption"
              value={formatJod(form.taxpayerStatus ? expenseLimit : 0)}
              readOnly
            />
            <Input
              label="Applied expense exemption"
              value={formatJod(calc?.exemptions?.appliedExpenseExemption || 0)}
              readOnly
            />
          </div>
          {calc ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Input label="Personal exemption" value={formatJod(calc.exemptions.personalExemption)} readOnly />
              <Input
                label="Spouse exemption"
                value={formatJod(calc.exemptions.spouseExemption)}
                readOnly
                hint="Supporter + spouse not working only"
              />
              <Input label="Total exemptions" value={formatJod(calc.exemptions.totalExemptions)} readOnly />
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">
              {preview?.error || 'Select taxpayer status to calculate exemptions.'}
            </p>
          )}
        </div>

        <div className="rounded-lg border border-border p-4">
          <p className="text-sm font-medium text-foreground">5. Tax calculation summary</p>
          {!calc ? (
            <p className="mt-3 text-sm text-muted">
              {preview?.error || 'Select taxpayer status to see the calculation preview.'}
            </p>
          ) : (
            <>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Input label="Total annual / period gross income" value={formatJod(calc.income.grossIncome)} readOnly />
                <Input label="Total applicable exemptions" value={formatJod(calc.exemptions.totalExemptions)} readOnly />
                <Input label="Total taxable income" value={formatJod(calc.taxableIncome)} readOnly />
                <Input label="Total number of brackets" value={String(calc.bracketCount)} readOnly />
                <Input label="Total annual / period income tax" value={formatJod(calc.totalIncomeTaxDue)} readOnly />
                <Input
                  label="Estimated average monthly income tax"
                  value={formatJod(calc.estimatedMonthlyTax)}
                  readOnly
                  hint={`Estimate = total tax ÷ ${calc.months} month(s) · not payroll withholding`}
                />
              </div>

              <div className="mt-4 max-h-96 overflow-auto rounded-lg border border-border">
                <table className="min-w-full text-left text-sm">
                  <thead className="sticky top-0 bg-surface text-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Bracket #</th>
                      <th className="px-3 py-2 font-medium">Taxable amount (JOD)</th>
                      <th className="px-3 py-2 font-medium">Tax rate (%)</th>
                      <th className="px-3 py-2 font-medium">Tax amount (JOD)</th>
                      <th className="px-3 py-2 font-medium">Remaining taxable (JOD)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calc.bracketBreakdown.map((row) => (
                      <tr key={`bracket-${row.bracketNumber}`} className="border-t border-border">
                        <td className="px-3 py-2 text-foreground">{row.bracketNumber}</td>
                        <td className="px-3 py-2 text-foreground">{formatJod(row.taxableAmount)}</td>
                        <td className="px-3 py-2 text-foreground">{row.ratePercent}%</td>
                        <td className="px-3 py-2 text-foreground">{formatJod(row.taxAmount)}</td>
                        <td className="px-3 py-2 text-foreground">{formatJod(row.remainingIncome)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {preview?.error && calc ? (
            <p className="mt-3 text-sm text-danger">{preview.error}</p>
          ) : null}
        </div>
      </LockFields>
    )
  }

  if (section === 'expat') {
    if (!isExpat) {
      return (
        <Alert tone="info">
          Expatriate fields show only when Employee type is Expat.
        </Alert>
      )
    }
    return (
      <LockFields locked={readOnly} className="grid gap-3 sm:grid-cols-2">
        <div data-field="visaNumber">
          <Input
            label="Visa number"
            value={form.visaNumber}
            onChange={update('visaNumber')}
            error={errFor('visaNumber')}
          />
        </div>
        <div data-field="visaExpiryDate">
          <DatePicker
            label="Visa expiry date"
            value={asDate(form.visaExpiryDate)}
            onChange={(value) => {
              clearErrors()
              setForm((current) => ({
                ...current,
                visaExpiryDate: value,
              }))
            }}
            error={errFor('visaExpiryDate')}
          />
        </div>
        <div data-field="workPermitNumber">
          <Input
            label="Work permit number"
            value={form.workPermitNumber}
            onChange={update('workPermitNumber')}
            error={errFor('workPermitNumber')}
          />
        </div>
        <div data-field="workPermitExpiryDate">
          <DatePicker
            label="Work permit expiry date"
            value={asDate(form.workPermitExpiryDate)}
            onChange={(value) => {
              clearErrors()
              setForm((current) => ({
                ...current,
                workPermitExpiryDate: value,
              }))
            }}
            error={errFor('workPermitExpiryDate')}
          />
        </div>
        <div className="sm:col-span-2">
          <Input label="Ticket details" value={form.ticketDetails} onChange={update('ticketDetails')} />
        </div>
      </LockFields>
    )
  }

  if (section === 'documents') {
    const fields = [
      'passport',
      'nationalId',
      'medicalInsuranceCard',
      'noCriminalRecord',
      'cv',
      'educationCertificates',
      'employmentCertificates',
      'otherCertificates',
      'familyBook',
      'bankDetails',
    ]
    if (isExpat) {
      fields.splice(2, 0, 'visa', 'workPermit')
    }

    return (
      <div className="flex flex-col gap-3">
        {!employeeId ? (
          <Alert tone="info">
            Files chosen here upload when you Save the new employee.
          </Alert>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map((key) => (
            <DocFileField
              key={key}
              label={DOC_FIELD_LABELS[key] || key}
              saved={form.documents?.[key]}
              pendingFile={pendingDocs?.[key]}
              readOnly={readOnly}
              onPick={(file) => { void handleDocPick(key, file) }}
              onClear={() => { void handleDocClear(key) }}
              onView={() => {
                const url = form.documents?.[key]?.url
                if (url) {
                  openAuthenticatedFile(url).catch((err) => {
                    if (setDocError) setDocError(err.message || 'Could not open file')
                  })
                }
              }}
            />
          ))}
        </div>
        {!isExpat ? (
          <p className="text-sm text-muted">Visa / work permit uploads appear when Employee type is Expat.</p>
        ) : null}
      </div>
    )
  }

  return null
}
