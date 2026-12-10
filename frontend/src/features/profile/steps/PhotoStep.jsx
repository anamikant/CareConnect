import { Button } from '../../../components/ui/index.js';
import PhotoUpload from '../components/PhotoUpload.jsx';

/** Optional profile photo; the last onboarding step. */
export default function PhotoStep({ profile, onSaved, onBack, submitLabel = 'Finish' }) {
  return (
    <div className="flex flex-col gap-5">
      <PhotoUpload photoUrl={profile?.photoUrl} />
      <div className="flex flex-wrap justify-between gap-3">
        {onBack ? (
          <Button variant="ghost" onClick={onBack}>
            Back
          </Button>
        ) : (
          <span />
        )}
        <Button onClick={() => onSaved?.(profile)}>
          {profile?.photoUrl ? submitLabel : `Skip and ${submitLabel.toLowerCase()}`}
        </Button>
      </div>
    </div>
  );
}
