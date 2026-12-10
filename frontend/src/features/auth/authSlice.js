import { createSlice } from '@reduxjs/toolkit';
import { authApi } from './api.js';
import { sessionEnded, sessionStarted } from './sessionActions.js';

/**
 * Auth state (plan A18): `unknown` until `GET /auth/me` answers on start, then `authenticated`
 * or `guest`. The user object comes from the server only; nothing is kept in browser storage.
 */
const initialState = { status: 'unknown', user: null };

const authenticated = (state, user) => {
  state.status = 'authenticated';
  state.user = user;
};

const slice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    userUpdated(state, action) {
      if (state.user) state.user = { ...state.user, ...action.payload };
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(sessionStarted, (state, action) => authenticated(state, action.payload))
      .addCase(sessionEnded, () => ({ status: 'guest', user: null }))
      .addMatcher(authApi.endpoints.me.matchFulfilled, (state, action) =>
        authenticated(state, action.payload.user),
      )
      .addMatcher(authApi.endpoints.me.matchRejected, (state, action) => {
        if (action.meta.condition) return;
        state.status = 'guest';
        state.user = null;
      })
      .addMatcher(authApi.endpoints.login.matchFulfilled, (state, action) =>
        authenticated(state, action.payload.user),
      )
      .addMatcher(authApi.endpoints.registerComplete.matchFulfilled, (state, action) =>
        authenticated(state, action.payload.user),
      );
  },
});

export const { userUpdated } = slice.actions;
export const authReducer = slice.reducer;

export const selectAuth = (state) => state.auth;
export const selectUser = (state) => state.auth.user;
export const selectAuthStatus = (state) => state.auth.status;
