import { zodResolver } from '@hookform/resolvers/zod';
import {
  DOCUMENT_TYPES,
  labelFor,
  VERIFICATION_CONSENT,
  verificationSubmitSchema,
} from '@careconnect/shared';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { Alert, Button, Card, Input, Select, Spinner } from '../../../components/ui/index.js';
import { applyFieldErrors, errorMessage } from '../../../lib/apiError.js';
import { selectUser } from '../../auth/authSlice.js';
import { useMyVerificationQuery, useSubmitVerificationMutation } from '../api.js';
import LiveCapture from '../components/LiveCapture.jsx';
import VerificationBanner from '../components/VerificationBanner.jsx';

const MAX_BYTES = 5 * 1024 * 1024;
const DOCUMENT_LABELS = {
  aadhaar_masked: 'Aadhaar (masked)',
  pan: 'PAN card',
  passport: 'Passport',
  driving_licence: 'Driving licence',
  voter_id: 'Voter ID',
};
const DOCUMENT_OPTIONS = DOCUMENT_TYPES.map((value) => ({
  value,
  label: DOCUMENT_LABELS[value] ?? labelFor(value),
}));

function fileProblem(file, label) {
  if (!file) return `Add your ${label}`;
  if (file.size > MAX_BYTES) return `The ${label} must be 5 MB or smaller`;
  return null;
}

/** Identity verification for seekers and providers (plan T2.4). */
export default function VerificationPage() {
  const user = useSelector(selectUser);
  const { data, isLoading, error } = useMyVerificationQuery();
  const [submit, submitState] = useSubmitVerificationMutation();
  const [files, setFiles] = useState({ document: null, livePhoto: null });
  const [fileErrors, setFileErrors] = useState({});
  const form = useForm({
    resolver: zodResolver(verificationSubmitSchema),
    defaultValues: {
      documentType: '',
      maskedAadhaar: '',
      consent: false,
      consentVersion: VERIFICATION_CONSENT.version,
    },
  });
  const { errors } = form.formState;
  const isAadhaar = useWatch({ control: form.control, name: 'documentType' }) === 'aadhaar_masked';

  const onSubmit = form.handleSubmit(async (values) => {
    const problems = {
      document: fileProblem(files.document, 'document'),
      livePhoto: fileProblem(files.livePhoto, 'live photo'),
    };
    setFileErrors(problems);
    if (problems.document || problems.livePhoto) return;
    try {
      await submit({ ...values, ...files }).unwrap();
      setFiles({ document: null, livePhoto: null });
      form.reset();
    } catch (err) {
      applyFieldErrors(err, form.setError);
    }
  });

  if (isLoading) return <Spinner className="m-auto text-blue-900" label="Loading" />;
  if (error) return <Alert tone="error">{errorMessage(error)}</Alert>;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold text-blue-950">Identity verification</h1>
      <VerificationBanner verification={data} role={user.role} />
      {!data.profileComplete && (
        <Alert tone="warning">
          Complete{' '}
          <Link to={`/${user.role}/profile`} className="font-semibold underline">
            your profile
          </Link>{' '}
          before verifying your identity.
        </Alert>
      )}
      {data.canSubmit && (
        <Card title="Submit your documents">
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
            <Select
              label="Document type"
              required
              placeholder="Choose…"
              options={DOCUMENT_OPTIONS}
              error={errors.documentType?.message}
              {...form.register('documentType')}
            />
            {isAadhaar && (
              <Input
                label="Masked Aadhaar number"
                required
                placeholder="XXXX XXXX 1234"
                hint="Only the last 4 digits. Never enter the full Aadhaar number."
                error={errors.maskedAadhaar?.message}
                {...form.register('maskedAadhaar')}
              />
            )}
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-700" htmlFor="document-file">
                Document <span className="text-red-600">*</span>
              </label>
              <input
                id="document-file"
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(event) =>
                  setFiles((f) => ({ ...f, document: event.target.files?.[0] ?? null }))
                }
              />
              <p className="text-xs text-slate-500">
                A photo or PDF of the front of the document, up to 5 MB.
              </p>
              {fileErrors.document && (
                <p role="alert" className="text-sm text-red-600">
                  {fileErrors.document}
                </p>
              )}
            </div>
            <LiveCapture
              value={files.livePhoto}
              onChange={(file) => setFiles((f) => ({ ...f, livePhoto: file }))}
              error={fileErrors.livePhoto}
            />
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
              <p>{VERIFICATION_CONSENT.text}</p>
              <label className="mt-3 flex items-start gap-2 font-medium">
                <input type="checkbox" className="mt-1" {...form.register('consent')} />I have read
                and agree to this.
              </label>
              {errors.consent && (
                <p role="alert" className="mt-1 text-red-600">
                  You must give your consent
                </p>
              )}
            </div>
            {submitState.error && <Alert tone="error">{errorMessage(submitState.error)}</Alert>}
            <div className="flex justify-end">
              <Button type="submit" loading={submitState.isLoading}>
                Submit for review
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
