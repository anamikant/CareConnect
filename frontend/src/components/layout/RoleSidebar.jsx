import { useSelector } from 'react-redux';
import { NavLink } from 'react-router';
import { selectUser } from '../../features/auth/authSlice.js';
import { navigationFor } from './navigation.js';

const itemClass = ({ isActive }) =>
  `block rounded-xl px-4 py-2.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-white/15 text-white' : 'text-blue-100 hover:bg-white/10 hover:text-white'
  }`;

export default function RoleSidebar({ onNavigate }) {
  const user = useSelector(selectUser);
  const items = navigationFor(user);
  return (
    <nav aria-label="Dashboard" className="flex flex-col gap-1">
      <p className="px-4 pb-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
        {user?.role === 'admin'
          ? 'Administration'
          : user?.role === 'provider'
            ? 'Care provider'
            : 'Care seeker'}
      </p>
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={itemClass}
          onClick={onNavigate}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}
