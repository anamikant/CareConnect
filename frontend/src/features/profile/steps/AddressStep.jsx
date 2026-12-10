import { addressFields, providerProfileObject } from '@careconnect/shared';
import { useCallback, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Alert, Input } from '../../../components/ui/index.js';
import { mapsEnabled } from '../../../lib/googleMaps.js';
import CoordinatesField from '../components/CoordinatesField.jsx';
import PlacesAutocomplete from '../components/PlacesAutocomplete.jsx';
import StepForm from '../components/StepForm.jsx';
import { fieldError, useStepForm } from '../hooks/useStepForm.js';

const coordinates = (value) =>
  (value.latitude === null || value.latitude === undefined) ===
  (value.longitude === null || value.longitude === undefined);
const addressSchema = z.object(addressFields).refine(coordinates, {
  message: 'Enter both latitude and longitude, or neither',
  path: ['latitude'],
});
const providerSchema = z
  .object({ ...addressFields, maxTravelKm: providerProfileObject.shape.maxTravelKm })
  .refine(coordinates, {
    message: 'Enter both latitude and longitude, or neither',
    path: ['latitude'],
  });

const TEXT_FIELDS = [
  ['addressLine1', 'Street address', true],
  ['addressLine2', 'Apartment, floor or landmark', false],
  ['city', 'City', true],
  ['state', 'State', true],
  ['postalCode', 'PIN code', true],
  ['country', 'Country code', true],
];

/**
 * Address and map location. Coordinates come from Places (when a browser key is set), the browser's
 * location or manual entry; without them the server geocodes the address when it can.
 */
export default function AddressStep({ role, profile, onSaved, onBack, submitLabel }) {
  const isProvider = role === 'provider';
  const [unplaced, setUnplaced] = useState(false);
  const { form, onSubmit, saving, error } = useStepForm({
    schema: isProvider ? providerSchema : addressSchema,
    defaultValues: {
      addressLine1: profile?.addressLine1 ?? '',
      addressLine2: profile?.addressLine2 ?? '',
      city: profile?.city ?? '',
      state: profile?.state ?? '',
      postalCode: profile?.postalCode ?? '',
      country: profile?.country ?? 'IN',
      latitude: profile?.latitude ?? null,
      longitude: profile?.longitude ?? null,
      ...(isProvider && { maxTravelKm: profile?.maxTravelKm ?? 10 }),
    },
    onSaved: (saved) => {
      const placed = saved.latitude !== null && saved.latitude !== undefined;
      setUnplaced(!placed);
      if (placed) return onSaved?.(saved);
      return undefined;
    },
  });
  const { errors } = form.formState;
  const [latitude, longitude] = useWatch({
    control: form.control,
    name: ['latitude', 'longitude'],
  });
  const coords = { latitude, longitude };
  const { setValue } = form;

  const setCoords = useCallback(
    ({ latitude, longitude }) => {
      setValue('latitude', latitude, { shouldValidate: true });
      setValue('longitude', longitude, { shouldValidate: true });
    },
    [setValue],
  );
  const onPlace = useCallback(
    (place) => {
      for (const key of ['addressLine1', 'city', 'state', 'postalCode']) {
        if (place[key]) setValue(key, place[key], { shouldValidate: true });
      }
      setCoords(place);
    },
    [setValue, setCoords],
  );

  return (
    <StepForm
      onSubmit={onSubmit}
      error={error}
      saving={saving}
      submitLabel={submitLabel}
      onBack={onBack}
    >
      {mapsEnabled() && <PlacesAutocomplete onPlace={onPlace} />}
      <div className="grid gap-4 sm:grid-cols-2">
        {TEXT_FIELDS.map(([name, label, required]) => (
          <Input
            key={name}
            label={label}
            required={required}
            error={errors[name]?.message}
            {...form.register(name)}
          />
        ))}
      </div>
      <CoordinatesField value={coords} onChange={setCoords} />
      {fieldError(errors, 'latitude') && (
        <p role="alert" className="text-sm text-red-600">
          {fieldError(errors, 'latitude')}
        </p>
      )}
      {isProvider && (
        <Input
          label="How far will you travel? (km)"
          type="number"
          min={1}
          max={200}
          required
          error={errors.maxTravelKm?.message}
          {...form.register('maxTravelKm')}
        />
      )}
      {unplaced && (
        <Alert tone="warning">
          We saved your address but could not place it on the map. Use your current location or
          enter the coordinates, then save again.
        </Alert>
      )}
    </StepForm>
  );
}
