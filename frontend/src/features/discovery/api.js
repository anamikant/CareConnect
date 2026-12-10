import { baseApi, unwrap } from '../../api/baseApi.js';

/** Discovery endpoints (plan §7). */
export const discoveryApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    searchProviders: build.query({
      query: (params) => ({ url: '/providers/search', params }),
      transformResponse: (response) => ({ items: response.data, meta: response.meta }),
      providesTags: ['Providers'],
    }),
    publicProvider: build.query({
      query: (profileId) => `/providers/${profileId}`,
      transformResponse: unwrap,
      providesTags: (_result, _error, id) => [{ type: 'Providers', id }],
    }),
    providerReviews: build.query({
      query: ({ profileId, cursor }) => ({
        url: `/providers/${profileId}/reviews`,
        params: { cursor },
      }),
      transformResponse: (response) => ({
        items: response.data,
        nextCursor: response.meta?.nextCursor ?? null,
      }),
      providesTags: ['Review'],
    }),
  }),
});

export const { useSearchProvidersQuery, usePublicProviderQuery, useProviderReviewsQuery } =
  discoveryApi;
