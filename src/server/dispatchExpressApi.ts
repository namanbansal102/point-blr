import type {Request, Response} from 'express';
import type {NextApiRequest, NextApiResponse} from 'next';
import {app} from '../../server';

export function dispatchExpressApi(req: NextApiRequest, res: NextApiResponse, route: string): void {
  const query = new URL(req.url || '/', 'http://localhost').search;
  req.url = `${route}${query}`;
  app(req as unknown as Request, res as unknown as Response);
}
