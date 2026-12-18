import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

// Page data loads run under heavy parallel CI load; keep findBy* from flaking at the 1s default.
configure({ asyncUtilTimeout: 5000 });

// Routes are lazy-loaded in the app. Warm those chunks before tests so the first render
// waits on behaviour, not on Vite transforming a page during the assertion timeout.
import '../src/pages/Dashboard.jsx';
import '../src/pages/Login.jsx';
import '../src/pages/Register.jsx';
import '../src/pages/Settings.jsx';
import '../src/pages/AllTasks.jsx';
import '../src/pages/MyDay.jsx';
import '../src/pages/Notes.jsx';
import '../src/pages/Documents.jsx';
import '../src/pages/Assistant.jsx';
import '../src/pages/Upcoming.jsx';
import '../src/pages/Completed.jsx';
import '../src/pages/Archived.jsx';
import '../src/pages/Board.jsx';
import '../src/pages/Calendar.jsx';
import '../src/pages/Productivity.jsx';
import '../src/pages/NotFound.jsx';

// Vitest runs without globals here, so RTL cannot auto-register its cleanup.
afterEach(cleanup);

// jsdom has no layout engine; TipTap/ProseMirror calls these when the editor is clicked.
if (!document.elementFromPoint) document.elementFromPoint = () => null;
if (!Range.prototype.getClientRects) {
  Range.prototype.getClientRects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
}
if (!Range.prototype.getBoundingClientRect) {
  Range.prototype.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON() {},
  });
}
if (!HTMLElement.prototype.scrollIntoView) HTMLElement.prototype.scrollIntoView = () => {};
