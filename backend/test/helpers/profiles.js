import { DELHI } from './geo.js';

/** A complete seeker profile payload (Delhi). */
export function seekerProfilePayload(overrides = {}) {
  return {
    dateOfBirth: '1980-04-12',
    gender: 'female',
    occupation: 'Teacher',
    addressLine1: '12 Janpath',
    city: 'New Delhi',
    state: 'Delhi',
    postalCode: '110001',
    country: 'IN',
    latitude: DELHI.lat,
    longitude: DELHI.lng,
    careLevel: 'moderate',
    currentSituation: 'Mother recovering from a hip operation.',
    needsDescription: 'Daily help with mobility, meals and medication for my mother.',
    assistanceTypes: ['mobility', 'meals', 'medication'],
    supportRequirements: ['Speaks Hindi'],
    emergencyContact: { name: 'Ravi Kumar', relation: 'Brother', phone: '+919811111111' },
    ...overrides,
  };
}

/** A complete provider profile payload at `point` (Delhi by default). */
export function providerProfilePayload(overrides = {}, point = DELHI) {
  return {
    dateOfBirth: '1988-09-02',
    gender: 'female',
    headline: 'Experienced elderly-care nurse',
    bio: 'Registered nurse with ten years of home-care experience for elderly patients.',
    professionalBackground: 'GNM nursing diploma; hospital and home care.',
    experienceYears: 10,
    workHistory: [{ employer: 'Apollo Home Care', role: 'Nurse', from: '2016-01', to: null }],
    qualifications: [{ title: 'GNM Nursing', institution: 'AIIMS', year: 2012 }],
    certifications: [{ name: 'BLS', issuer: 'AHA', year: 2023 }],
    hourlyRate: 45_000,
    isAvailable: true,
    addressLine1: '5 Lodhi Road',
    city: 'New Delhi',
    state: 'Delhi',
    postalCode: '110003',
    country: 'IN',
    latitude: point.lat,
    longitude: point.lng,
    maxTravelKm: 20,
    specializations: ['elderly_care', 'nursing'],
    serviceTypes: ['hourly', 'day_care'],
    languages: ['hi', 'en'],
    ...overrides,
  };
}

export const WEEKDAY_SLOTS = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
  dayOfWeek,
  startTime: '09:00',
  endTime: '17:00',
}));

/** Registers a provider and saves a complete profile; returns the agent, user and profile. */
export async function completeProvider(agent, overrides = {}, point = DELHI) {
  const res = await agent
    .put('/api/v1/providers/me/profile')
    .send(providerProfilePayload(overrides, point));
  if (res.status !== 200) throw new Error(`profile save failed: ${JSON.stringify(res.body)}`);
  const slots = await agent.put('/api/v1/providers/me/availability').send({ slots: WEEKDAY_SLOTS });
  return slots.body.data;
}
