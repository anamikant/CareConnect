import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { applyFieldErrors } from '../../../lib/apiError.js';
import { useSaveProfile } from './useMyProfile.js';

/**
 * One profile form step: validates with `schema`, saves through the role's upsert endpoint and
 * calls `onSaved(profile)`. Server field errors land on the matching inputs.
 */
export function useStepForm({ schema, defaultValues, toBody = (values) => values, onSaved }) {
  const [save, { isLoading, error }] = useSaveProfile();
  const form = useForm({ resolver: zodResolver(schema), defaultValues, mode: 'onTouched' });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const profile = await save(toBody(values)).unwrap();
      await onSaved?.(profile, values);
    } catch (err) {
      applyFieldErrors(err, form.setError);
    }
  });

  return { form, onSubmit, saving: isLoading, error };
}

/** `errors` lookup for dotted paths such as `emergencyContact.phone`. */
export function fieldError(errors, path) {
  return path.split('.').reduce((node, key) => node?.[key], errors)?.message;
}
