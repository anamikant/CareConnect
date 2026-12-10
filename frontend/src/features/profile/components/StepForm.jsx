import { Alert, Button } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';

/** Form wrapper shared by every profile step: body, server error and the step's buttons. */
export default function StepForm({
  onSubmit,
  error,
  saving,
  submitLabel = 'Save',
  onBack,
  children,
}) {
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {children}
      {error && <Alert tone="error">{errorMessage(error)}</Alert>}
      <div className="flex flex-wrap justify-between gap-3">
        {onBack ? (
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit" loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
