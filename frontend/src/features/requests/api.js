import { baseApi, unwrap } from '../../api/baseApi.js';

const page = (response) => ({
  items: response.data,
  nextCursor: response.meta?.nextCursor ?? null,
});

/** Care request endpoints (plan §7). */
export const requestsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    createCareRequest: build.mutation({
      query: (body) => ({ url: '/care-requests', method: 'POST', body }),
      transformResponse: unwrap,
      invalidatesTags: ['CareRequest'],
    }),
    careRequests: build.query({
      query: ({ box, status, cursor }) => ({
        url: `/care-requests/${box}`,
        params: { status, cursor, limit: 20 },
      }),
      transformResponse: page,
      providesTags: ['CareRequest'],
    }),
    respondToRequest: build.mutation({
      query: ({ id, action, note }) => ({
        url: `/care-requests/${id}/${action}`,
        method: 'POST',
        body: action === 'cancel' ? undefined : { note: note || undefined },
      }),
      transformResponse: unwrap,
      invalidatesTags: ['CareRequest', 'Booking'],
    }),
  }),
});

export const { useCreateCareRequestMutation, useCareRequestsQuery, useRespondToRequestMutation } =
  requestsApi;
