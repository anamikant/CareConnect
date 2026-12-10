import { Link } from 'react-router';

export default function NotFoundPage() {
  return (
    <div className="flex flex-col items-center gap-4 px-6 py-24 text-center">
      <h1 className="text-4xl font-bold text-blue-950">Page not found</h1>
      <p className="text-slate-600">The page you are looking for does not exist.</p>
      <Link to="/" className="rounded-full bg-blue-900 px-6 py-3 font-semibold text-white">
        Go home
      </Link>
    </div>
  );
}
