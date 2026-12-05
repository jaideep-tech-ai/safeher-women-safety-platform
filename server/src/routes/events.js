import { Router } from 'express';
import { eventBus } from '../utils/events.js';

export function createEventsRouter({ authenticate }) {
  const router = Router();

  router.get('/stream', authenticate, (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const removeClient = eventBus.addClient(res, req.user);
    const heartbeat = setInterval(() => {
      try {
        res.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        clearInterval(heartbeat);
        removeClient();
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      removeClient();
    });
  });

  return router;
}
