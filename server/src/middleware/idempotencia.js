import { ApiError, erroDoBanco } from '../erros.js';

export function criarIdempotencia(db) {
  return async function idempotencia(req, res, next, usuarioId) {
    const chave = req.get('Idempotency-Key')?.trim();
    if (!['POST', 'PUT', 'PATCH'].includes(req.method) || !chave) return next();
    if (chave.length > 200 || !chave.trim())
      return next(new ApiError(422, 'CHAVE_IDEMPOTENCIA_INVALIDA', 'A chave de envio não é válida.'));

    try {
      const { error: erroInsert } = await db.from('idempotencia').insert({
        usuario_id: usuarioId,
        chave,
        status_http: 0,
        resposta: null,
      });

      if (erroInsert?.code === '23505') {
        const { data, error } = await db
          .from('idempotencia')
          .select('status_http, resposta, criado_em')
          .eq('usuario_id', usuarioId)
          .eq('chave', chave)
          .maybeSingle();
        if (error) throw erroDoBanco(error);
        if (!data || data.status_http === 0) {
          const pendenteHaMuitoTempo = data?.criado_em && Date.now() - Date.parse(data.criado_em) > 5 * 60 * 1000;
          if (pendenteHaMuitoTempo) {
            const { error: erroLimpeza } = await db
              .from('idempotencia')
              .delete()
              .eq('usuario_id', usuarioId)
              .eq('chave', chave)
              .eq('status_http', 0);
            if (erroLimpeza) throw erroDoBanco(erroLimpeza);
            return idempotencia(req, res, next, usuarioId);
          }
          res.set('Retry-After', '1');
          return res.status(503).json({ codigo: 'REQUISICAO_EM_PROCESSAMENTO', mensagem: 'Este envio ainda está sendo processado. Tente novamente em instantes.' });
        }
        res.status(data.status_http);
        return data.status_http === 204 ? res.end() : res.json(data.resposta);
      }
      if (erroInsert) throw erroDoBanco(erroInsert);

      const jsonOriginal = res.json.bind(res);
      const endOriginal = res.end.bind(res);
      let finalizada = false;

      async function guardarResposta(status, resposta) {
        if (finalizada) return;
        finalizada = true;
        let consulta;
        if (status >= 500) {
          consulta = db.from('idempotencia').delete().eq('usuario_id', usuarioId).eq('chave', chave);
        } else {
          consulta = db.from('idempotencia').update({ status_http: status, resposta }).eq('usuario_id', usuarioId).eq('chave', chave);
        }
        const { error } = await consulta;
        if (error) {
          await db.from('idempotencia').delete().eq('usuario_id', usuarioId).eq('chave', chave);
          throw erroDoBanco(error);
        }
      }

      res.json = function (resposta) {
        if (finalizada) return jsonOriginal(resposta);
        return guardarResposta(res.statusCode, resposta).then(() => jsonOriginal(resposta)).catch(next);
      };
      res.end = function (...args) {
        if (finalizada) return endOriginal(...args);
        return guardarResposta(res.statusCode, null).then(() => endOriginal(...args)).catch(next);
      };

      return next();
    } catch (error) {
      return next(error);
    }
  };
}
