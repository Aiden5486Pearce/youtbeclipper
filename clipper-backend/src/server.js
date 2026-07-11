import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { connectDatabase } from './config/db.js';
import authRoutes from './routes/auth.routes.js';
import jobsRoutes from './routes/jobs.routes.js';
import clipsRoutes from './routes/clips.routes.js';

const app = express();

app.use(
  cors({
    origin: ['http://localhost:5173'], // Vite dev server - add your deployed frontend URL later
    credentials: true,
  }),
);
app.use(express.json());

app.use('/auth', authRoutes);
app.use('/jobs', jobsRoutes);
app.use('/clips', clipsRoutes);

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Centralized error handler - catches anything thrown/rejected in routes
// that wasn't already handled, instead of the server silently hanging.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ message: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 4000;

async function bootstrap() {
  await connectDatabase();
  app.listen(PORT, () => console.log(`Clipper backend running on port ${PORT}`));
}

bootstrap();
