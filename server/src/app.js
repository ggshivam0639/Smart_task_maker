import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { env } from './config/env.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/error.js';
import { csrfProtection } from './middleware/csrf.js';
import { authRouter } from './routes/auth.routes.js';
import { taskRouter } from './routes/task.routes.js';
import { statsRouter } from './routes/stats.routes.js';
import { noteRouter } from './routes/note.routes.js';
import { documentRouter } from './routes/document.routes.js';
import { folderRouter } from './routes/folder.routes.js';
import { habitRouter } from './routes/habits.routes.js';
import { focusRouter } from './routes/focus.routes.js';
import { aiRouter } from './routes/ai.routes.js';

export const app = express();

app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(csrfProtection);

app.get('/api/health', (req, res) => {
  res.json({ data: { status: 'ok', env: env.NODE_ENV, time: new Date().toISOString() } });
});

app.use('/api/auth', authRouter);
app.use('/api/tasks', taskRouter);
app.use('/api/stats', statsRouter);
app.use('/api/notes', noteRouter);
app.use('/api/documents', documentRouter);
app.use('/api/folders', folderRouter);
app.use('/api/habits', habitRouter);
app.use('/api/focus', focusRouter);
app.use('/api/ai', aiRouter);

app.use(notFound);
app.use(errorHandler);
