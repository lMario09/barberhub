import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../lib/errors.js';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada.' });
};

interface PgErrorLike {
  code?: string;
  constraint?: string;
  type?: string;
  name?: string;
  message?: string;
}

const UNIQUE_CONSTRAINT_MESSAGES: Record<string, string> = {
  barbershops_slug_unique: 'Já existe uma barbearia com este slug.',
  users_email_unique: 'Já existe uma conta com este e-mail.',
  appointments_active_slot_unique: 'Este horário já está reservado. Escolha outro horário.',
  haircut_records_appointment_unique: 'Já existe um corte registrado para este agendamento.',
};

export function errorHandler(error: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    res.status(error.status).json({
      error: error.message,
      ...(error.code ? { code: error.code } : {}),
    });
    return;
  }

  const candidate = (error ?? {}) as PgErrorLike;

  if (candidate.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Corpo da requisição inválido. Envie um JSON válido.' });
    return;
  }

  if (candidate.type === 'entity.too.large') {
    res.status(413).json({ error: 'Requisição muito grande.' });
    return;
  }

  if (candidate.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'A imagem deve ter no máximo 5 MB.' });
    return;
  }

  if (typeof candidate.code === 'string' && candidate.code.startsWith('LIMIT_')) {
    res.status(400).json({ error: 'Envio de arquivo inválido. Envie apenas uma imagem.' });
    return;
  }

  if (candidate.code === '23505') {
    const message =
      (candidate.constraint && UNIQUE_CONSTRAINT_MESSAGES[candidate.constraint]) ||
      'Já existe um registro com estes dados.';
    res.status(409).json({ error: message });
    return;
  }

  if (candidate.code === '23514' || candidate.code === '23503' || candidate.code === '22P02') {
    res.status(400).json({ error: 'Dados inválidos.' });
    return;
  }

  console.error('[api] erro inesperado:', {
    name: candidate.name,
    code: candidate.code,
    message: candidate.message,
  });
  res.status(500).json({ error: 'Erro interno do servidor. Tente novamente.' });
}
