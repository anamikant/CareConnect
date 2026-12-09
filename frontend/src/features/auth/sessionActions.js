import { createAction } from '@reduxjs/toolkit';

/**
 * Session actions shared by the auth slice and the API layer. They live in their own file so the
 * base API (which reacts to 401s) and the slice never import each other.
 */
export const sessionStarted = createAction('auth/sessionStarted');
export const sessionEnded = createAction('auth/sessionEnded');
