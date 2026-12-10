import { VERIFICATION_CONSENT } from '@careconnect/shared';
import { expect, test } from '@playwright/test';

/**
 * The PDF §18 flow end to end: two members sign up with an emailed code, complete their
 * profiles, get verified by an admin, then a seeker finds the carer, sends a care request, the
 * carer accepts, the booking runs to completion and the seeker reviews it.
 *
 * Profile details and the verification upload go through the API from the signed-in browser
 * session (the camera capture cannot run headless); everything else is driven through the UI.
 */

const MAILPIT = process.env.MAILPIT_API_URL ?? 'http://127.0.0.1:8025';
// A quiet spot (Shillong) so search finds this run's carer and not other test data.
const HOME = { latitude: 25.5788, longitude: 91.8933 };
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const today = () => new Date().toISOString().slice(0, 10);
const stamp = () => process.env.E2E_STAMP ?? String(Date.now());
const phone = () => `+9198${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;

async function otpFor(email) {
  for (let i = 0; i < 50; i += 1) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`);
    const body = await res.json();
    const subject = body.messages?.[0]?.Subject ?? '';
    const code = subject.match(/\b(\d{6})\b/)?.[1];
    if (code) return code;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`no code mailed to ${email}`);
}

async function register(page, { role, name, email, password }) {
  await page.goto('/register');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send verification code' }).click();
  await page.getByLabel('Verification code').fill(await otpFor(email));
  await page.getByRole('button', { name: 'Verify code' }).click();
  await page.getByLabel(role === 'seeker' ? /I need care/ : /I provide care/).check();
  await page.getByLabel('Full name').fill(name);
  await page.getByLabel('Mobile number').fill(phone());
  await page.getByLabel(/^Password/).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/onboarding/);
}

async function api(page, method, path, data) {
  const res = await page.request.fetch(`/api/v1${path}`, { method, data });
  expect(res.status(), `${method} ${path}: ${await res.text()}`).toBeLessThan(300);
  return res.json();
}

async function submitVerification(page) {
  const res = await page.request.post('/api/v1/verification', {
    multipart: {
      documentType: 'pan',
      consent: 'true',
      consentVersion: VERIFICATION_CONSENT.version,
      document: { name: 'pan.png', mimeType: 'image/png', buffer: PNG },
      livePhoto: { name: 'me.png', mimeType: 'image/png', buffer: PNG },
    },
  });
  expect(res.status(), await res.text()).toBe(201);
}

test('seeker finds a verified carer, books, completes and reviews', async ({ browser }) => {
  const id = stamp();
  const seekerName = `Sita E2e${id.slice(-5)}`;
  const providerName = `Pia E2e${id.slice(-5)}`;
  const password = 'passw0rd!e2e';

  // 1. Sign-up with an emailed one-time code, for both roles.
  const seeker = await (await browser.newContext()).newPage();
  await register(seeker, {
    role: 'seeker',
    name: seekerName,
    email: `seeker-${id}@careconnect.test`,
    password,
  });
  const provider = await (await browser.newContext()).newPage();
  await register(provider, {
    role: 'provider',
    name: providerName,
    email: `provider-${id}@careconnect.test`,
    password,
  });

  // 2. Profiles and identity documents.
  await api(seeker, 'PUT', '/seekers/me/profile', {
    dateOfBirth: '1980-04-12',
    gender: 'female',
    addressLine1: '1 Police Bazaar',
    city: 'Shillong',
    state: 'Meghalaya',
    postalCode: '793001',
    country: 'IN',
    ...HOME,
    careLevel: 'moderate',
    needsDescription: 'Daily help with mobility, meals and medication for my mother.',
    assistanceTypes: ['mobility', 'meals'],
    emergencyContact: { name: 'Ravi Kumar', relation: 'Brother', phone: '+919811111111' },
  });
  await api(provider, 'PUT', '/providers/me/profile', {
    dateOfBirth: '1988-09-02',
    gender: 'female',
    headline: 'Experienced elderly-care nurse',
    bio: 'Registered nurse with ten years of home-care experience for elderly patients.',
    experienceYears: 10,
    hourlyRate: 45_000,
    isAvailable: true,
    addressLine1: '5 Laitumkhrah',
    city: 'Shillong',
    state: 'Meghalaya',
    postalCode: '793003',
    country: 'IN',
    latitude: HOME.latitude + 0.01,
    longitude: HOME.longitude,
    maxTravelKm: 20,
    specializations: ['elderly_care', 'nursing'],
    serviceTypes: ['hourly'],
    languages: ['en'],
  });
  await api(provider, 'PUT', '/providers/me/availability', {
    slots: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '08:00',
      endTime: '20:00',
    })),
  });
  await submitVerification(seeker);
  await submitVerification(provider);

  // 3. An admin reviews and approves both.
  const admin = await (await browser.newContext()).newPage();
  await admin.goto('/login');
  await admin.getByLabel('Email address').fill(process.env.E2E_ADMIN_EMAIL);
  await admin.getByLabel(/^Password/).fill(process.env.E2E_ADMIN_PASSWORD);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await expect(admin.getByLabel('Platform statistics')).toBeVisible();
  for (const name of [seekerName, providerName]) {
    await admin.goto('/admin/verifications');
    await admin
      .getByRole('row', { name: new RegExp(name) })
      .getByRole('link', { name: 'Review' })
      .click();
    await admin.getByRole('button', { name: 'Approve' }).click();
    await expect(admin.getByText(/approved/i).first()).toBeVisible();
  }

  // 4. The seeker searches near home, opens the carer and sends a care request.
  await seeker.goto('/seeker/search');
  await seeker.getByRole('link', { name: providerName }).click();
  await seeker.getByRole('button', { name: 'Send care request' }).click();
  const dialog = seeker.getByRole('dialog');
  await dialog.getByLabel('Start date').fill(today());
  await dialog.getByLabel('Days').fill('3');
  await dialog.getByLabel('Hours per day').fill('4');
  await dialog.getByLabel(/proposed rate/).fill('450');
  await dialog.getByLabel('Elderly care').check();
  await dialog
    .getByLabel(/What do you need help with/)
    .fill('Help for my mother after her operation.');
  await dialog.getByRole('button', { name: 'Send request' }).click();
  await expect(seeker).toHaveURL(/\/seeker\/requests/);
  await expect(seeker.getByText(providerName).first()).toBeVisible();

  // 5. The carer is notified in real time and accepts; a booking is created.
  await provider.goto('/provider/requests');
  await expect(provider.getByRole('button', { name: /Notifications, \d+ unread/ })).toBeVisible();
  await provider.getByRole('button', { name: 'Accept' }).click();
  await provider.getByRole('tab', { name: /accepted/i }).click();
  await provider.getByRole('link', { name: 'Open the booking' }).click();
  const bookingUrl = new URL(provider.url()).pathname;

  // 6. The seeker confirms; the carer starts and completes the care.
  await seeker.goto(bookingUrl.replace('/provider/', '/seeker/'));
  await seeker.getByRole('button', { name: 'Confirm booking' }).click();
  await expect(seeker.getByText('Confirmed').first()).toBeVisible();
  await provider.reload();
  await provider.getByRole('button', { name: 'Start care' }).click();
  await provider.getByRole('button', { name: 'Mark as completed' }).click();
  await expect(provider.getByText('Completed').first()).toBeVisible();

  // 7. The seeker reviews the completed booking; the rating shows on the carer's profile.
  await seeker.reload();
  await seeker.getByLabel('4 stars').check({ force: true });
  await seeker.getByLabel(/Comment/).fill('Kind and punctual.');
  await seeker.getByRole('button', { name: 'Submit review' }).click();
  await expect(seeker.getByText(/Reviewed/)).toBeVisible();
  await seeker.goto('/seeker/reviews');
  await expect(seeker.getByText('Kind and punctual.')).toBeVisible();
});
