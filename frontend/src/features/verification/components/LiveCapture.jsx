import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button } from '../../../components/ui/index.js';

/**
 * Live photo: the camera through `getUserMedia` when available, otherwise a file picker that asks
 * phones for the front camera. `onChange(file | null)`.
 */
export default function LiveCapture({ value, onChange, error }) {
  const video = useRef(null);
  const [stream, setStream] = useState(null);
  const [cameraError, setCameraError] = useState(null);
  const canUseCamera = Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (video.current && stream) video.current.srcObject = stream;
    return () => stream?.getTracks().forEach((track) => track.stop());
  }, [stream]);

  const preview = useMemo(() => (value ? URL.createObjectURL(value) : null), [value]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  async function start() {
    setCameraError(null);
    try {
      setStream(
        await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }),
      );
    } catch {
      setCameraError(
        'We could not open your camera. Allow camera access or upload a photo instead.',
      );
    }
  }

  function capture() {
    const el = video.current;
    const canvas = document.createElement('canvas');
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext('2d').drawImage(el, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onChange(new File([blob], 'live-photo.jpg', { type: 'image/jpeg' }));
        setStream(null);
      },
      'image/jpeg',
      0.92,
    );
  }

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-medium text-slate-700">
        Live photo <span className="text-red-600">*</span>
      </legend>
      {stream ? (
        <div className="flex flex-col items-start gap-2">
          <video
            ref={video}
            autoPlay
            playsInline
            muted
            className="w-full max-w-sm rounded-xl bg-black"
          />
          <div className="flex gap-2">
            <Button onClick={capture}>Take photo</Button>
            <Button variant="ghost" onClick={() => setStream(null)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {value && preview && (
            <img
              src={preview}
              alt="Your live photo"
              className="h-24 w-24 rounded-xl object-cover"
            />
          )}
          {canUseCamera && (
            <Button variant="secondary" onClick={start}>
              {value ? 'Retake with camera' : 'Use my camera'}
            </Button>
          )}
          <label className="text-sm text-slate-600">
            <span className="mr-2">{canUseCamera ? 'or upload a photo' : 'Upload a photo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="user"
              aria-label="Upload a live photo"
              onChange={(event) => onChange(event.target.files?.[0] ?? null)}
            />
          </label>
        </div>
      )}
      <p className="text-xs text-slate-500">
        Face the camera in good light, without sunglasses or a mask.
      </p>
      {cameraError && <Alert tone="warning">{cameraError}</Alert>}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </fieldset>
  );
}
