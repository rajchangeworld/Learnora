import { Link } from 'react-router-dom';
import { Container } from '../ui/Container';
import { Logo } from '../ui/Logo';

const COLUMNS = [
  {
    title: 'Learn',
    links: [
      { to: '/boards', label: 'Explore boards' },
      { to: '/videos', label: 'Video lessons' },
      { to: '/papers', label: 'Previous year papers' },
      { to: '/tests', label: 'Online tests' },
    ],
  },
  {
    title: 'Learnora',
    links: [
      { to: '/about', label: 'About' },
      { to: '/news', label: 'Board news' },
      { to: '/contact', label: 'Contact' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { to: '/privacy', label: 'Privacy policy' },
      { to: '/terms', label: 'Terms of use' },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface text-muted">
      <Container className="grid gap-10 py-14 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo inverse />
          <p className="mt-4 max-w-xs text-sm leading-relaxed">
            Your learning journey starts here. Notes, papers, tests and board updates for every class, every board.
          </p>
        </div>
        {COLUMNS.map((col) => (
          <div key={col.title}>
            <h3 className="text-sm font-semibold text-fg">{col.title}</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {col.links.map((l) => (
                <li key={l.to}>
                  <Link to={l.to} className="transition-colors hover:text-fg">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Container>
      <div className="border-t border-white/10">
        <Container className="flex flex-col gap-2 py-6 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} Learnora. Built for students across India.</p>
          <p>Official board material is always linked to its original source.</p>
        </Container>
      </div>
    </footer>
  );
}
