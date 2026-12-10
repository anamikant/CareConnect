import { baseApi, unwrap } from '../../api/baseApi.js';

/** Auth endpoints (plan §7). Every response's `user` is the signed-in user's own view. */
export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    me: build.query({ query: () => '/auth/me', transformResponse: unwrap, providesTags: ['Me'] }),
    login: build.mutation({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      transformResponse: unwrap,
    }),
    logout: build.mutation({ query: () => ({ url: '/auth/logout', method: 'POST' }) }),
    logoutAll: build.mutation({ query: () => ({ url: '/auth/logout-all', method: 'POST' }) }),
    registerStart: build.mutation({
      query: (body) => ({ url: '/auth/register/start', method: 'POST', body }),
    }),
    registerVerify: build.mutation({
      query: (body) => ({ url: '/auth/register/verify', method: 'POST', body }),
      transformResponse: unwrap,
    }),
    registerComplete: build.mutation({
      query: (body) => ({ url: '/auth/register/complete', method: 'POST', body }),
      transformResponse: unwrap,
    }),
    forgotPassword: build.mutation({
      query: (body) => ({ url: '/auth/password/forgot', method: 'POST', body }),
    }),
    resetPassword: build.mutation({
      query: (body) => ({ url: '/auth/password/reset', method: 'POST', body }),
    }),
    updateMe: build.mutation({
      query: (body) => ({ url: '/users/me', method: 'PATCH', body }),
      transformResponse: unwrap,
    }),
    changePassword: build.mutation({
      query: (body) => ({ url: '/users/me/password', method: 'POST', body }),
    }),
  }),
});

export const {
  useMeQuery,
  useLoginMutation,
  useLogoutMutation,
  useLogoutAllMutation,
  useRegisterStartMutation,
  useRegisterVerifyMutation,
  useRegisterCompleteMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useUpdateMeMutation,
  useChangePasswordMutation,
} = authApi;
