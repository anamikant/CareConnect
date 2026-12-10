import { useState } from 'react';
import { assets } from '../../../assets/assets.js';
import { Alert, Button } from '../../../components/ui/index.js';
import { errorMessage } from '../../../lib/apiError.js';
import { useUploadPhotoMutation } from '../api.js';

const MAX_BYTES = 5 * 1024 * 1024;

/** Profile photo upload (JPEG, PNG or WebP up to 5 MB; the server checks the real file type). */
export default function PhotoUpload({ photoUrl }) {
  const [upload, { isLoading, error }] = useUploadPhotoMutation();
  const [localError, setLocalError] = useState(null);

  async function onChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setLocalError('The photo must be 5 MB or smaller.');
      return;
    }
    setLocalError(null);
    try {
      await upload(file).unwrap();
    } catch {
      // Shown through `error`.
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <img
        src={photoUrl || assets.profile_icon}
        alt="Profile"
        className="h-28 w-28 rounded-full border-4 border-blue-100 object-cover"
      />
      <div className="flex flex-col gap-2">
        <label className="inline-flex">
          <span className="sr-only">Choose a profile photo</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={onChange}
            className="hidden"
            id="photo-input"
          />
          <Button
            variant="secondary"
            loading={isLoading}
            onClick={() => document.getElementById('photo-input').click()}
          >
            {photoUrl ? 'Change photo' : 'Upload a photo'}
          </Button>
        </label>
        <p className="text-xs text-slate-500">
          A clear photo of your face. JPEG, PNG or WebP, up to 5 MB.
        </p>
        {(localError || error) && <Alert tone="error">{localError ?? errorMessage(error)}</Alert>}
      </div>
    </div>
  );
}
