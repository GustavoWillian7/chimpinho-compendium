import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Auth } from '../../auth.js';
import type { Database } from '../../db/client.js';
import { ProgressService } from './service.js';

export async function progressRoutes(
  app: FastifyInstance,
  opts: { db: Database; auth: Auth; clock?: () => Date },
) {
  const service = new ProgressService(opts.db, opts.auth, opts.clock);

  const headersOf = (request: FastifyRequest) => {
    const headers = new Headers();
    for (const [k, v] of Object.entries(request.headers)) if (typeof v === 'string') headers.set(k, v);
    return headers;
  };

  app.get('/api/v1/progress', async (request) => service.get(headersOf(request)));

  app.post('/api/v1/xp-test', async (request) => service.setTestMode(headersOf(request), true));
  app.delete('/api/v1/xp-test', async (request) => service.setTestMode(headersOf(request), false));

  app.get('/api/v1/goals', async (request) => service.listGoals(headersOf(request)));

  app.post('/api/v1/goals', async (request, reply) => {
    reply.status(201);
    return service.createGoal(headersOf(request), request.body);
  });

  app.delete<{ Params: { id: string } }>('/api/v1/goals/:id', async (request) =>
    service.deleteGoal(headersOf(request), request.params.id),
  );

  app.get('/api/v1/history', async (request) => service.history(headersOf(request)));

  app.get('/api/v1/achievements', async (request) => service.listAchievements(headersOf(request)));

  app.post('/api/v1/achievements', async (request, reply) => {
    reply.status(201);
    return service.createAchievement(headersOf(request), request.body);
  });

  app.delete<{ Params: { id: string } }>('/api/v1/achievements/:id', async (request) =>
    service.deleteAchievement(headersOf(request), request.params.id),
  );
}
