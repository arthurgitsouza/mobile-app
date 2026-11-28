import test from 'node:test';
import assert from 'node:assert/strict';
import { criarIdempotencia } from '../src/middleware/idempotencia.js';

function bancoFalso() {
  const linhas = new Map();
  const chaveDaLinha = (linha) => `${linha.usuario_id}:${linha.chave}`;
  return {
    linhas,
    from() {
      const filtros = {};
      let acao;
      let dados;
      const consulta = {
        select() { return this; },
        eq(campo, valor) { filtros[campo] = valor; return this; },
        maybeSingle: async () => ({ data: linhas.get(`${filtros.usuario_id}:${filtros.chave}`) || null, error: null }),
        insert: async (linha) => {
          const id = chaveDaLinha(linha);
          if (linhas.has(id)) return { error: { code: '23505' } };
          linhas.set(id, { ...linha, criado_em: new Date().toISOString() });
          return { error: null };
        },
        update(patch) { acao = 'update'; dados = patch; return this; },
        delete() { acao = 'delete'; return this; },
        then(resolve, reject) {
          const id = `${filtros.usuario_id}:${filtros.chave}`;
          if (acao === 'delete') linhas.delete(id);
          if (acao === 'update' && linhas.has(id)) linhas.set(id, { ...linhas.get(id), ...dados });
          return Promise.resolve({ error: null }).then(resolve, reject);
        },
      };
      return consulta;
    },
  };
}

function respostaFalsa() {
  return {
    statusCode: 200,
    status(codigo) { this.statusCode = codigo; return this; },
    set(nome, valor) { this.headers ||= {}; this.headers[nome] = valor; return this; },
    json(corpo) { this.corpo = corpo; this.enviada = true; return this; },
    end() { this.enviada = true; return this; },
  };
}

function requisicao(chave = 'q1') {
  return { method: 'POST', get: (nome) => nome === 'Idempotency-Key' ? chave : undefined };
}

test('uma chave repetida devolve a resposta original sem chamar a rota de novo', async () => {
  const db = bancoFalso();
  const middleware = criarIdempotencia(db);
  const primeira = respostaFalsa();
  let continuou = false;
  await middleware(requisicao(), primeira, () => { continuou = true; }, 'usuario-1');
  assert.equal(continuou, true);
  await primeira.status(201).json({ rdoId: 'rdo-1' });

  const repetida = respostaFalsa();
  let chamouRota = false;
  await middleware(requisicao(), repetida, () => { chamouRota = true; }, 'usuario-1');
  assert.equal(chamouRota, false);
  assert.equal(repetida.statusCode, 201);
  assert.deepEqual(repetida.corpo, { rdoId: 'rdo-1' });
});

test('uma repetição enquanto a primeira chamada está em andamento pode ser tentada de novo', async () => {
  const db = bancoFalso();
  db.linhas.set('usuario-1:q1', { usuario_id: 'usuario-1', chave: 'q1', status_http: 0, resposta: null });
  const resposta = respostaFalsa();
  let chamouRota = false;
  await criarIdempotencia(db)(requisicao(), resposta, () => { chamouRota = true; }, 'usuario-1');
  assert.equal(chamouRota, false);
  assert.equal(resposta.statusCode, 503);
  assert.equal(resposta.headers['Retry-After'], '1');
});

test('remove uma chave que ficou presa após uma chamada interrompida', async () => {
  const db = bancoFalso();
  db.linhas.set('usuario-1:q1', {
    usuario_id: 'usuario-1', chave: 'q1', status_http: 0, resposta: null,
    criado_em: new Date(Date.now() - 6 * 60 * 1000).toISOString(),
  });
  let chamouRota = false;
  await criarIdempotencia(db)(requisicao(), respostaFalsa(), () => { chamouRota = true; }, 'usuario-1');
  assert.equal(chamouRota, true);
  assert.equal(db.linhas.get('usuario-1:q1').status_http, 0);
});

test('resposta 204 é repetida sem corpo', async () => {
  const db = bancoFalso();
  const middleware = criarIdempotencia(db);
  const primeira = respostaFalsa();
  await middleware(requisicao(), primeira, () => {}, 'usuario-1');
  await primeira.status(204).end();

  const repetida = respostaFalsa();
  await middleware(requisicao(), repetida, () => assert.fail('A rota não deveria ser chamada'), 'usuario-1');
  assert.equal(repetida.statusCode, 204);
  assert.equal(repetida.enviada, true);
});

test('erro 5xx libera a chave para uma nova tentativa', async () => {
  const db = bancoFalso();
  const middleware = criarIdempotencia(db);
  const primeira = respostaFalsa();
  await middleware(requisicao(), primeira, () => {}, 'usuario-1');
  await primeira.status(500).json({ codigo: 'ERRO_INTERNO' });
  assert.equal(db.linhas.has('usuario-1:q1'), false);

  let chamouRota = false;
  await middleware(requisicao(), respostaFalsa(), () => { chamouRota = true; }, 'usuario-1');
  assert.equal(chamouRota, true);
});

test('sem chave de idempotência a requisição segue normalmente', async () => {
  const resposta = respostaFalsa();
  let chamouRota = false;
  await criarIdempotencia(bancoFalso())(requisicao(null), resposta, () => { chamouRota = true; }, 'usuario-1');
  assert.equal(chamouRota, true);
});
