import { configureStore } from '@reduxjs/toolkit';
import { baseApi } from '../api/baseApi.js';
import { authReducer } from '../features/auth/authSlice.js';

/** @param {object} [preloadedState] Tests preload `auth`. */
export function makeStore(preloadedState) {
  return configureStore({
    reducer: { auth: authReducer, [baseApi.reducerPath]: baseApi.reducer },
    middleware: (getDefault) => getDefault().concat(baseApi.middleware),
    preloadedState,
  });
}
