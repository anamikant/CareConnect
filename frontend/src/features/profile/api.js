import { baseApi, unwrap } from '../../api/baseApi.js';

/** Profile endpoints (plan §7). Saves are upserts; omitted fields keep their value. */
export const profileApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    seekerProfile: build.query({
      query: () => '/seekers/me/profile',
      transformResponse: unwrap,
      providesTags: ['Profile'],
    }),
    saveSeekerProfile: build.mutation({
      query: (body) => ({ url: '/seekers/me/profile', method: 'PUT', body }),
      transformResponse: unwrap,
      invalidatesTags: ['Profile'],
    }),
    providerProfile: build.query({
      query: () => '/providers/me/profile',
      transformResponse: unwrap,
      providesTags: ['Profile'],
    }),
    saveProviderProfile: build.mutation({
      query: (body) => ({ url: '/providers/me/profile', method: 'PUT', body }),
      transformResponse: unwrap,
      invalidatesTags: ['Profile'],
    }),
    saveAvailability: build.mutation({
      query: (slots) => ({ url: '/providers/me/availability', method: 'PUT', body: { slots } }),
      transformResponse: unwrap,
      invalidatesTags: ['Profile'],
    }),
    uploadPhoto: build.mutation({
      query: (file) => {
        const body = new FormData();
        body.append('photo', file);
        return { url: '/files/profile-photo', method: 'POST', body };
      },
      transformResponse: unwrap,
      invalidatesTags: ['Profile'],
    }),
    geocode: build.mutation({
      query: (address) => ({ url: '/geo/geocode', params: { address } }),
    }),
  }),
});

export const {
  useSeekerProfileQuery,
  useSaveSeekerProfileMutation,
  useProviderProfileQuery,
  useSaveProviderProfileMutation,
  useSaveAvailabilityMutation,
  useUploadPhotoMutation,
  useGeocodeMutation,
} = profileApi;
