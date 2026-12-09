import { useSelector } from 'react-redux';
import { Link } from 'react-router';
import { assets } from '../assets/assets.js';
import { selectAuth } from '../features/auth/authSlice.js';
import { homePathFor } from '../lib/roles.js';

const PROMISES = ['Verified identities', 'Reviewed by our team', 'Private documents'];
const STEPS = [
  ['Create your profile', 'Tell us your care needs, or your caregiving experience.'],
  ['Find a match nearby', 'Search verified carers who travel to your area.'],
  ['Request and book', 'Send a request, agree the terms, and start care.'],
];
const VALUES = [
  [
    '🔒',
    'Trust & safety',
    'Every carer and family is identity-checked by a person before they can book.',
  ],
  [
    '❤️',
    'Compassion',
    'We care about families and carers alike, and build for respectful connections.',
  ],
  ['⚡', 'Clarity', 'Clear requests, agreed terms and a full history for every booking.'],
];

/** Landing page, ported from the original CareConnect design. */
export default function HomePage() {
  const { status, user } = useSelector(selectAuth);
  const signedIn = status === 'authenticated';
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-blue-900 via-blue-950 to-purple-900 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-20 lg:grid-cols-2 lg:py-28">
          <div className="text-center lg:text-left">
            <h1 className="text-5xl font-bold leading-tight md:text-6xl">
              Find trusted care
              <span className="mt-3 block text-blue-200">for your loved ones</span>
            </h1>
            <p className="mt-6 max-w-2xl text-lg font-light text-blue-100 md:text-xl">
              Connect with verified carers for childcare and elderly care. Safe, reliable and
              personal care for your family.
            </p>
            <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row lg:justify-start">
              <Link
                to={signedIn ? homePathFor(user) : '/register'}
                className="rounded-full border-2 border-white bg-white px-10 py-4 text-lg font-bold text-blue-900 shadow-2xl transition hover:scale-105 hover:bg-blue-50"
              >
                {signedIn ? 'Go to your dashboard' : 'Find carers'}
              </Link>
              {!signedIn && (
                <Link
                  to="/register"
                  className="rounded-full border-2 border-white/50 px-10 py-4 text-lg font-bold text-white transition hover:scale-105 hover:bg-white hover:text-blue-900"
                >
                  Become a carer
                </Link>
              )}
            </div>
            <ul className="mt-10 grid max-w-2xl gap-4 sm:grid-cols-3">
              {PROMISES.map((text) => (
                <li key={text} className="flex items-center justify-center gap-3 lg:justify-start">
                  <span
                    className="rounded-2xl bg-green-500/20 p-2 text-green-400"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span className="font-semibold text-blue-200">{text}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-center lg:justify-end">
            <img
              src={assets.banner1}
              alt="A carer with a family"
              className="max-h-96 rounded-3xl border-4 border-white/20 object-cover shadow-2xl lg:max-h-[480px]"
            />
          </div>
        </div>
      </section>

      <section id="about" className="bg-gradient-to-br from-white to-blue-50 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mx-auto mb-14 max-w-3xl text-center">
            <h2 className="bg-gradient-to-r from-blue-950 to-purple-800 bg-clip-text text-4xl font-bold text-transparent md:text-5xl">
              About CareConnect
            </h2>
            <p className="mt-5 text-lg text-slate-800">
              We help families find trusted carers, and carers find meaningful work, with
              transparency and safety at every step.
            </p>
          </div>
          <div className="mb-16 grid gap-6 md:grid-cols-3">
            {VALUES.map(([icon, title, text]) => (
              <div
                key={title}
                className="rounded-xl border border-blue-800 bg-blue-950 p-8 text-center shadow-lg"
              >
                <div
                  className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-blue-200 text-2xl"
                  aria-hidden="true"
                >
                  {icon}
                </div>
                <h3 className="mb-2 text-xl font-bold text-white">{title}</h3>
                <p className="text-blue-200">{text}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl bg-gradient-to-r from-blue-950 to-purple-900 p-8 text-white">
            <h2 className="mb-8 text-center text-3xl font-bold">How CareConnect works</h2>
            <ol className="grid gap-8 md:grid-cols-3">
              {STEPS.map(([title, text], index) => (
                <li key={title} className="text-center">
                  <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-xl font-bold">
                    {index + 1}
                  </span>
                  <h3 className="mb-2 text-xl font-bold">{title}</h3>
                  <p className="text-blue-100">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </>
  );
}
