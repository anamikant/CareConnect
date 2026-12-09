import { assets } from './assets/assets.js';

/** Placeholder landing page until the router and pages arrive in T1.3. */
export default function App() {
  return (
    <main className="min-h-screen bg-background text-text flex flex-col items-center justify-center gap-6 px-6 text-center">
      <img src={assets.logotitle} alt="CareConnect" className="h-16 floating" />
      <h1 className="text-3xl font-semibold text-primary-dull">CareConnect</h1>
      <p className="max-w-md text-lg text-slate-600">
        Connecting families with verified care providers. The new experience is on its way.
      </p>
    </main>
  );
}
