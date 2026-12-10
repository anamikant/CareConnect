import { useSelector } from 'react-redux';
import { selectUser } from '../../auth/authSlice.js';
import {
  useProviderProfileQuery,
  useSaveProviderProfileMutation,
  useSaveSeekerProfileMutation,
  useSeekerProfileQuery,
} from '../api.js';

/** The signed-in seeker's or provider's own profile, with the matching save mutation. */
export function useMyProfile() {
  const user = useSelector(selectUser);
  const isProvider = user?.role === 'provider';
  const seeker = useSeekerProfileQuery(undefined, { skip: user?.role !== 'seeker' });
  const provider = useProviderProfileQuery(undefined, { skip: !isProvider });
  const query = isProvider ? provider : seeker;
  return { role: user?.role, ...query, profile: query.data };
}

export function useSaveProfile() {
  const user = useSelector(selectUser);
  const seeker = useSaveSeekerProfileMutation();
  const provider = useSaveProviderProfileMutation();
  return user?.role === 'provider' ? provider : seeker;
}
