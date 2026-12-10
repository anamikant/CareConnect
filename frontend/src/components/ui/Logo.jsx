import { Link } from 'react-router';
import { assets } from '../../assets/assets.js';

export default function Logo({ to = '/', className = 'h-10' }) {
  return (
    <Link to={to} className="inline-flex items-center" aria-label="CareConnect home">
      <img src={assets.logotitle} alt="CareConnect" className={className} />
    </Link>
  );
}
