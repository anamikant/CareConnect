import { z } from 'zod';
import {
  ASSISTANCE_TYPES,
  CARE_LEVELS,
  GENDERS,
  LANGUAGES,
  SERVICE_TYPES,
  SPECIALIZATIONS,
} from '../enums.js';
import { latitudeSchema, longitudeSchema, moneySchema, phoneSchema } from './common.js';

/**
 * Seeker and provider profiles (plan §6.4, §6.5). Saving is an upsert: every field is optional and
 * omitted fields keep their stored value; the server decides when a profile is complete.
 */

const text = (max) => z.string().trim().max(max);
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable();

/** `YYYY-MM-DD` for an adult (18–110 years old). */
export const adultDateOfBirthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Enter a real date')
  .refine((value) => {
    const born = new Date(`${value}T00:00:00Z`);
    const now = new Date();
    const age =
      now.getUTCFullYear() -
      born.getUTCFullYear() -
      (now.getUTCMonth() < born.getUTCMonth() ||
      (now.getUTCMonth() === born.getUTCMonth() && now.getUTCDate() < born.getUTCDate())
        ? 1
        : 0);
    return age >= 18 && age <= 110;
  }, 'You must be at least 18 years old');

const uniqueList = (values, max) =>
  z
    .array(z.enum(values))
    .max(max)
    .transform((list) => [...new Set(list)]);

/** Address plus optional coordinates (both or neither). */
export const addressFields = {
  addressLine1: text(120).min(3, 'Enter the street address'),
  addressLine2: optionalText(120),
  city: text(80).min(2, 'Enter the city'),
  state: text(80).min(2, 'Enter the state'),
  postalCode: text(12).regex(/^[A-Za-z0-9 -]{3,12}$/, 'Enter a valid postal code'),
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/, 'Use a 2-letter country code'),
  latitude: latitudeSchema.nullable(),
  longitude: longitudeSchema.nullable(),
};

const bothOrNeither = (value) =>
  (value.latitude === undefined || value.latitude === null) ===
  (value.longitude === undefined || value.longitude === null);
const coordinatesRule = {
  message: 'Send both latitude and longitude, or neither',
  path: ['latitude'],
};

/** Optional select: an empty choice means null. */
const emptyToNull = (value) => (value === '' ? null : value);
export const genderSchema = z.preprocess(emptyToNull, z.enum(GENDERS).nullable());

export const emergencyContactSchema = z.object({
  name: text(80).min(2, 'Enter the contact name'),
  relation: text(40).min(2, 'Enter the relationship'),
  phone: phoneSchema,
});

/** Every seeker field, all required (forms pick from this). */
export const seekerProfileObject = z.object({
  dateOfBirth: adultDateOfBirthSchema,
  gender: genderSchema,
  occupation: optionalText(80),
  ...addressFields,
  careLevel: z.enum(CARE_LEVELS, { error: 'Choose the level of care' }),
  currentSituation: optionalText(2000),
  needsDescription: text(2000).min(10, 'Describe the care you need (at least 10 characters)'),
  assistanceTypes: uniqueList(ASSISTANCE_TYPES, ASSISTANCE_TYPES.length),
  supportRequirements: z.array(text(120).min(1)).max(10),
  emergencyContact: emergencyContactSchema,
});

export const seekerProfileSchema = seekerProfileObject
  .partial()
  .refine(bothOrNeither, coordinatesRule);

const yearMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use YYYY-MM');
const year = z.coerce.number().int().min(1950).max(2100);

export const workHistoryItemSchema = z.object({
  employer: text(120).min(2),
  role: text(80).min(2),
  from: yearMonth,
  to: yearMonth.nullable().optional(),
  description: optionalText(500).optional(),
});

export const qualificationSchema = z.object({
  title: text(120).min(2),
  institution: text(120).min(2),
  year,
});

export const certificationSchema = z.object({
  name: text(120).min(2),
  issuer: text(120).min(2),
  year,
  expiresOn: yearMonth.nullable().optional(),
});

/** Hourly rate in paise: ₹50 to ₹50,000. */
export const hourlyRateSchema = moneySchema
  .refine((value) => value >= 5_000, 'The hourly rate must be at least ₹50')
  .refine((value) => value <= 5_000_000, 'The hourly rate must be at most ₹50,000');

/** Every provider field, all required (forms pick from this). */
export const providerProfileObject = z.object({
  dateOfBirth: adultDateOfBirthSchema,
  gender: genderSchema,
  headline: text(120).min(5, 'Write a short headline (at least 5 characters)'),
  bio: text(3000).min(30, 'Tell families about yourself (at least 30 characters)'),
  professionalBackground: optionalText(3000),
  experienceYears: z.coerce.number().int().min(0).max(60),
  workHistory: z.array(workHistoryItemSchema).max(20),
  qualifications: z.array(qualificationSchema).max(20),
  certifications: z.array(certificationSchema).max(20),
  hourlyRate: hourlyRateSchema,
  isAvailable: z.boolean(),
  ...addressFields,
  maxTravelKm: z.coerce.number().int().min(1, 'At least 1 km').max(200, 'At most 200 km'),
  specializations: uniqueList(SPECIALIZATIONS, SPECIALIZATIONS.length),
  serviceTypes: uniqueList(SERVICE_TYPES, SERVICE_TYPES.length),
  languages: uniqueList(LANGUAGES, LANGUAGES.length),
});

export const providerProfileSchema = providerProfileObject
  .partial()
  .refine(bothOrNeither, coordinatesRule);

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');

export const availabilitySlotSchema = z
  .object({
    dayOfWeek: z.coerce.number().int().min(0).max(6),
    startTime: time,
    endTime: time,
  })
  .refine((slot) => slot.endTime > slot.startTime, {
    message: 'The end time must be after the start time',
    path: ['endTime'],
  });

export const availabilitySchema = z.object({
  slots: z.array(availabilitySlotSchema).max(28, 'At most 28 time slots'),
});

export const geocodeQuerySchema = z.object({ address: z.string().trim().min(3).max(300) });
export const reverseGeocodeQuerySchema = z.object({ lat: latitudeSchema, lng: longitudeSchema });
