'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, type SubmitErrorHandler } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AlertCircle, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input, Select } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { submitRegistrationAction } from '@/features/registration/actions'
import { indramayuDistricts, villagesForDistrict } from '@/features/registration/indramayu-regions'
import { suggestRegistrationEntryYear } from '@/features/registration/entry-year'
import { registrationCreateSchema, type RegistrationCreateInput } from '@/features/registration/schemas'

function createRegistrationSubmitToken() {
  const cryptoApi = globalThis.crypto
  const bytes = new Uint8Array(16)

  if (typeof cryptoApi?.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

type StepField = keyof RegistrationCreateInput

const registrationSteps: { headingId: string; label: string; fields: StepField[] }[] = [
  { headingId: 'identity-heading', label: 'Data utama', fields: ['fullName', 'email', 'whatsapp'] },
  { headingId: 'background-heading', label: 'Pendidikan dan domisili', fields: ['campus', 'major', 'semester', 'entryYear', 'district', 'village', 'address'] },
  { headingId: 'motivation-heading', label: 'Cerita singkat', fields: ['reasons', 'organizationExperience', 'consent'] },
]

export function RegisterForm() {
  const router = useRouter()
  const [step, setStep] = useState(0)
  const focusNextHeading = useRef(false)
  const advancing = useRef(false)
  const [globalError, setGlobalError] = useState('')
  const [submitToken, setSubmitToken] = useState('')
  const [sessionStorageUnavailable, setSessionStorageUnavailable] = useState(false)
  const [invalidFieldToFocus, setInvalidFieldToFocus] = useState<keyof RegistrationCreateInput | null>(null)
  const {
    register,
    clearErrors,
    handleSubmit,
    trigger,
    getFieldState,
    resetField,
    setValue,
    watch,
    formState: { errors, isSubmitting, isValidating },
  } = useForm<RegistrationCreateInput>({
    resolver: zodResolver(registrationCreateSchema),
    defaultValues: { consent: false },
    shouldFocusError: false,
  })
  useEffect(() => {
    if (!isSubmitting && invalidFieldToFocus) {
      const field = document.getElementsByName(invalidFieldToFocus)[0]
      if (field instanceof HTMLElement) field.focus()
      setInvalidFieldToFocus(null)
    }
  }, [invalidFieldToFocus, isSubmitting, step])
  useEffect(() => {
    if (!focusNextHeading.current) return
    focusNextHeading.current = false
    document.getElementById(registrationSteps[step].headingId)?.focus()
  }, [step])
  useEffect(() => {
    const storageKey = 'ikmi:registration-submit-token'
    let token: string
    try {
      token = window.sessionStorage.getItem(storageKey) || ''
      if (!/^[0-9a-f-]{36}$/i.test(token)) {
        token = createRegistrationSubmitToken()
        window.sessionStorage.setItem(storageKey, token)
      }
    } catch {
      token = createRegistrationSubmitToken()
      setSessionStorageUnavailable(true)
    }
    setSubmitToken(token)
  }, [])
  const district = watch('district')
  const villages = villagesForDistrict(district || '')
  const { onChange: onDistrictChange, ...districtField } = register('district')
  const { onChange: onSemesterChange, ...semesterField } = register('semester')

  const onSubmit = async (data: RegistrationCreateInput) => {
    setGlobalError('')
    let result: Awaited<ReturnType<typeof submitRegistrationAction>>
    try {
      result = await submitRegistrationAction(data, submitToken)
    } catch {
      setGlobalError('Pendaftaran belum dapat dikonfirmasi karena koneksi terputus. Silakan coba kembali; percobaan ulang memakai sesi yang sama dan tidak membuat data ganda.')
      return
    }

    if (result.success && result.registrationNumber && result.receiptProof) {
      router.push(`/gabung/success?req=${encodeURIComponent(result.registrationNumber)}&proof=${encodeURIComponent(result.receiptProof)}`)
      return
    }

    setGlobalError(result.error || 'Data belum dapat dikirim. Silakan coba kembali.')
  }

  const onInvalid: SubmitErrorHandler<RegistrationCreateInput> = (invalidErrors) => {
    setGlobalError('Periksa kembali kolom yang diberi tanda merah sebelum mengirim data.')
    const invalidStep = registrationSteps.findIndex(({ fields }) => fields.some((field) => invalidErrors[field]))
    if (invalidStep >= 0) navigate(invalidStep, registrationSteps[invalidStep].fields.find((field) => invalidErrors[field]))
  }

  const currentStep = registrationSteps[step]
  const finalStep = step === registrationSteps.length - 1

  function navigate(nextStep: number, field?: StepField) {
    if (nextStep !== step) focusNextHeading.current = !field
    setStep(nextStep)
    setInvalidFieldToFocus(field ?? null)
  }

  async function handlePhaseSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (advancing.current || isSubmitting) return
    if (finalStep) {
      if (submitToken) await handleSubmit(onSubmit, onInvalid)(event)
      return
    }

    setGlobalError('')
    advancing.current = true
    try {
      if (await trigger(currentStep.fields)) {
        navigate(step + 1)
      } else {
        setGlobalError('Periksa kolom yang ditandai sebelum melanjutkan.')
        const firstInvalid = currentStep.fields.find((field) => getFieldState(field).invalid)
        if (firstInvalid) setInvalidFieldToFocus(firstInvalid)
      }
    } finally {
      advancing.current = false
    }
  }

  return (
    <form
      onSubmit={handlePhaseSubmit}
      className="rounded-lg border border-border bg-surface p-4 shadow-sm sm:p-6"
      noValidate
    >
      <ol aria-label="Tahap pendaftaran" className="mb-5 flex justify-center gap-3 border-b border-border pb-4">
        {registrationSteps.map((item, index) => (
          <li key={item.headingId} aria-current={index === step ? 'step' : undefined}>
            <span className={index === step ? 'grid size-9 place-items-center rounded-full bg-primary font-bold text-white' : 'grid size-9 place-items-center rounded-full border border-border bg-surface-alt font-semibold text-text-secondary'} aria-hidden="true">{index + 1}</span>
            <span className="sr-only">Tahap {index + 1}: {item.label}</span>
          </li>
        ))}
      </ol>
      {globalError ? (
        <div className="mb-5 flex items-start gap-3 rounded-md border border-destructive/20 bg-destructive/10 p-3 text-destructive" role="alert">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <p className="text-sm font-semibold leading-6">{globalError}</p>
        </div>
      ) : null}
      {sessionStorageUnavailable ? (
        <p className="mb-5 rounded-md border border-warning/30 bg-warning-surface p-3 text-sm leading-6 text-warning-foreground" role="status">
          Penyimpanan sesi browser tidak tersedia. Anda tetap dapat mengirim, tetapi jangan muat ulang halaman sampai nomor referensi tampil agar percobaan ulang tetap memakai sesi yang sama.
        </p>
      ) : null}

      <section hidden={step !== 0} className="space-y-4" aria-labelledby="identity-heading">
        <div className="border-b border-border pb-3">
          <h3 id="identity-heading" tabIndex={-1} className="font-heading text-xl font-extrabold text-balance text-primary">Data utama</h3>
          <p className="mt-1 text-sm leading-6 text-text-secondary">Siapkan nama lengkap, email, dan nomor WhatsApp aktif. Data dipakai untuk verifikasi keanggotaan dan tidak membuat akun dashboard.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama lengkap" htmlFor="fullName" error={errors.fullName?.message} required className="sm:col-span-2">
            <Input id="fullName" autoComplete="name" {...register('fullName')} disabled={isSubmitting} aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? 'fullName-error' : undefined} placeholder="Sesuai identitas Anda" />
          </Field>
          <Field label="Email" htmlFor="email" error={errors.email?.message} required>
            <Input id="email" type="email" inputMode="email" autoComplete="email" {...register('email')} disabled={isSubmitting} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? 'email-error' : undefined} placeholder="nama@email.com" />
          </Field>
          <Field label="Nomor WhatsApp" htmlFor="whatsapp" error={errors.whatsapp?.message} required>
            <Input id="whatsapp" type="tel" inputMode="tel" autoComplete="tel" {...register('whatsapp')} disabled={isSubmitting} aria-invalid={Boolean(errors.whatsapp)} aria-describedby={errors.whatsapp ? 'whatsapp-error' : undefined} placeholder="Contoh: 081234567890" />
          </Field>
        </div>
      </section>

      <section hidden={step !== 1} className="space-y-4" aria-labelledby="background-heading">
        <div className="border-b border-border pb-3">
          <h3 id="background-heading" tabIndex={-1} className="font-heading text-xl font-extrabold text-balance text-primary">Pendidikan dan domisili</h3>
          <p className="mt-1 text-sm leading-6 text-text-secondary">Siapkan data kuliah dan alamat. Pastikan desa sesuai dengan kecamatan asal Anda.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kampus / institusi" htmlFor="campus" error={errors.campus?.message} required>
            <Input id="campus" {...register('campus')} disabled={isSubmitting} aria-invalid={Boolean(errors.campus)} aria-describedby={errors.campus ? 'campus-error' : undefined} placeholder="Nama kampus atau institusi" />
          </Field>
          <Field label="Program studi" htmlFor="major" error={errors.major?.message} required>
            <Input id="major" {...register('major')} disabled={isSubmitting} aria-invalid={Boolean(errors.major)} aria-describedby={errors.major ? 'major-error' : undefined} placeholder="Program studi Anda" />
          </Field>
          <Field label="Semester" htmlFor="semester" error={errors.semester?.message} required>
            <Select id="semester" {...semesterField} onChange={(event) => {
              void onSemesterChange(event)
              const year = suggestRegistrationEntryYear(event.target.value)
              if (year === null) resetField('entryYear')
              else setValue('entryYear', year, { shouldDirty: true })
              clearErrors('entryYear')
            }} disabled={isSubmitting} aria-invalid={Boolean(errors.semester)} aria-describedby={errors.semester ? 'semester-error' : undefined} defaultValue="">
              <option value="" disabled>Pilih semester</option>
              {Array.from({ length: 14 }, (_, index) => index + 1).map((semester) => (
                <option key={semester} value={String(semester)}>Semester {semester}</option>
              ))}
              <option value="Lainnya">Lainnya</option>
            </Select>
          </Field>
          <Field label="Tahun masuk" htmlFor="entryYear" error={errors.entryYear?.message} description="Terisi setelah memilih semester. Ubah jika berbeda." required>
            <Input id="entryYear" type="number" inputMode="numeric" min={1990} max={2100} {...register('entryYear')} disabled={isSubmitting} aria-invalid={Boolean(errors.entryYear)} aria-describedby={errors.entryYear ? 'entryYear-error' : 'entryYear-description'} placeholder="Contoh: 2026" />
          </Field>
          <Field label="Kecamatan asal" htmlFor="district" error={errors.district?.message} required>
            <Select
              id="district"
              {...districtField}
              onChange={(event) => {
                onDistrictChange(event)
                setValue('village', '', { shouldDirty: true })
                clearErrors('village')
              }}
              disabled={isSubmitting}
              aria-invalid={Boolean(errors.district)} aria-describedby={errors.district ? 'district-error' : undefined}
              defaultValue=""
            >
              <option value="" disabled>Pilih kecamatan</option>
              {indramayuDistricts.map((districtName) => <option key={districtName} value={districtName}>{districtName}</option>)}
            </Select>
          </Field>
          <Field label="Desa / kelurahan" htmlFor="village" error={errors.village?.message} required>
            <Select id="village" {...register('village')} disabled={!district || isSubmitting} aria-invalid={Boolean(errors.village)} aria-describedby={errors.village ? 'village-error' : undefined} defaultValue="">
              <option value="" disabled>{district ? 'Pilih desa atau kelurahan' : 'Pilih kecamatan terlebih dahulu'}</option>
              {villages.map((villageName) => <option key={villageName} value={villageName}>{villageName}</option>)}
            </Select>
          </Field>
          <Field label="Alamat domisili" htmlFor="address" error={errors.address?.message} required className="sm:col-span-2">
            <Textarea id="address" rows={3} {...register('address')} disabled={isSubmitting} aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? 'address-error' : undefined} placeholder="Alamat tempat tinggal Anda saat ini" />
          </Field>
        </div>
      </section>

      <section hidden={step !== 2} className="space-y-4" aria-labelledby="motivation-heading">
        <div className="border-b border-border pb-3">
          <h3 id="motivation-heading" tabIndex={-1} className="font-heading text-xl font-extrabold text-balance text-primary">Cerita singkat Anda</h3>
          <p className="mt-1 text-sm leading-6 text-text-secondary">Ceritakan alasan Anda ingin bergabung. Pengalaman organisasi boleh dikosongkan. Tim IKMI akan menghubungi Anda melalui WhatsApp.</p>
        </div>
        <Field label="Alasan ingin bergabung" htmlFor="reasons" error={errors.reasons?.message} required>
          <Textarea id="reasons" rows={4} {...register('reasons')} disabled={isSubmitting} aria-invalid={Boolean(errors.reasons)} aria-describedby={errors.reasons ? 'reasons-error' : undefined} placeholder="Ceritakan motivasi Anda bergabung bersama IKMI Cirebon" />
        </Field>
        <div className="grid gap-4">
          <Field label="Pengalaman organisasi" htmlFor="organizationExperience" error={errors.organizationExperience?.message} description="Opsional">
            <Textarea id="organizationExperience" aria-invalid={Boolean(errors.organizationExperience)} aria-describedby={errors.organizationExperience ? 'organizationExperience-error' : 'organizationExperience-description'} rows={3} {...register('organizationExperience')} disabled={isSubmitting} placeholder="Organisasi atau kegiatan yang pernah diikuti" />
          </Field>
        </div>
        <div className="border-t border-border pt-4">
        <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-text-secondary">
          <input type="checkbox" aria-invalid={Boolean(errors.consent)} aria-describedby={errors.consent ? 'registration-consent-error' : undefined} {...register('consent')} disabled={isSubmitting} className="mt-0.5 h-5 w-5 shrink-0 accent-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent" />
          <span>Saya menyetujui penggunaan data ini untuk proses verifikasi dan komunikasi keanggotaan IKMI Cirebon.</span>
        </label>
        {errors.consent ? <p id="registration-consent-error" className="mt-2 text-sm font-semibold text-destructive" role="alert">{errors.consent.message}</p> : null}

        </div>
      </section>
      <input {...register('bot_field')} type="text" className="sr-only" autoComplete="off" tabIndex={-1} aria-hidden="true" />
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          {step > 0 ? <Button type="button" variant="secondary" disabled={isSubmitting || isValidating} onClick={() => { setGlobalError(''); navigate(step - 1) }}>Kembali</Button> : null}
          <Button type="submit" disabled={isSubmitting || isValidating || (finalStep && !submitToken)} className="w-full sm:w-auto">
            {isSubmitting ? 'Mengirim data...' : finalStep ? 'Kirim Data Bergabung' : 'Lanjut'}
            {!isSubmitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
          </Button>
        </div>
    </form>
  )
}
