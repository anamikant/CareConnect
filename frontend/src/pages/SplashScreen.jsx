import { assets } from '../assets/assets.js';
import { Spinner } from '../components/ui/index.js';

/** Shown until `GET /auth/me` tells us who is signed in. */
export default function SplashScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-white">
      <img src={assets.logotitle} alt="CareConnect" className="floating h-14" />
      <Spinner className="text-blue-900" />
    </div>
  );
}
