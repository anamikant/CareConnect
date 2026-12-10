import { baseApi, unwrap } from '../../api/baseApi.js';

const page = (response) => ({
  items: response.data,
  nextCursor: response.meta?.nextCursor ?? null,
});

/** Verification endpoints (plan §7): the member's own status and submission, and admin review. */
export const verificationApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    myVerification: build.query({
      query: () => '/verification/me',
      transformResponse: unwrap,
      providesTags: ['Verification'],
    }),
    submitVerification: build.mutation({
      query: ({ documentType, maskedAadhaar, consentVersion, document, livePhoto }) => {
        const body = new FormData();
        body.append('documentType', documentType);
        if (maskedAadhaar) body.append('maskedAadhaar', maskedAadhaar);
        body.append('consent', 'true');
        body.append('consentVersion', consentVersion);
        body.append('document', document);
        body.append('livePhoto', livePhoto, livePhoto.name || 'live-photo.jpg');
        return { url: '/verification', method: 'POST', body };
      },
      transformResponse: unwrap,
      invalidatesTags: ['Verification', 'Profile'],
    }),
    verificationQueue: build.query({
      query: ({ status, cursor }) => ({
        url: '/admin/verifications',
        params: { status, cursor, limit: 20 },
      }),
      transformResponse: page,
      providesTags: ['Verification'],
    }),
    verificationForReview: build.query({
      query: (id) => `/admin/verifications/${id}`,
      transformResponse: unwrap,
      providesTags: (_result, _error, id) => [{ type: 'Verification', id }],
    }),
    // Each fetch is audited on the server, and the URL lasts 5 minutes: never cache it for long.
    verificationFile: build.query({
      query: ({ id, kind }) => `/admin/verifications/${id}/files/${kind}`,
      transformResponse: unwrap,
      keepUnusedDataFor: 0,
    }),
    decideVerification: build.mutation({
      query: ({ id, ...body }) => ({
        url: `/admin/verifications/${id}/decision`,
        method: 'POST',
        body,
      }),
      transformResponse: unwrap,
      invalidatesTags: ['Verification'],
    }),
  }),
});

export const {
  useMyVerificationQuery,
  useSubmitVerificationMutation,
  useVerificationQueueQuery,
  useVerificationForReviewQuery,
  useVerificationFileQuery,
  useDecideVerificationMutation,
} = verificationApi;
