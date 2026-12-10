import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router';
import { baseApi } from '../../../api/baseApi.js';
import { useLogoutMutation } from '../api.js';
import { sessionEnded } from '../sessionActions.js';

/** Signs out on the server, clears every cached query and returns to the login page. */
export function useSignOut() {
  const [logout, { isLoading }] = useLogoutMutation();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  async function signOut() {
    try {
      await logout().unwrap();
    } catch {
      // The local session ends either way; the cookies expire on their own.
    }
    dispatch(sessionEnded());
    dispatch(baseApi.util.resetApiState());
    navigate('/login', { replace: true });
  }
  return { signOut, isLoading };
}
