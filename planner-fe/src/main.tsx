import { createRoot } from 'react-dom/client';
import './theme/tokens.css';
import './theme/base.css';
import './utils/dates';
import { App } from './App';

// Whether the page has a scrollbar, so that opening a window does not move the page (base.css).
new ResizeObserver(() =>
  document.documentElement.toggleAttribute('data-scrolls', document.body.scrollHeight > innerHeight),
).observe(document.body);
createRoot(document.getElementById('root')!).render(<App />);
