import test from 'node:test';
import assert from 'node:assert/strict';
import { doBanco, paraBanco } from '../src/mapear.js';

test('mantém os nomes de campos especiais usados pelo banco', () => {
  const dados = {
    engenheiroRT: 'Eng. Ana',
    engenheiroRTId: 'usuario-1',
    referenciaEAP: '2.1.4',
    metodo2fa: 'otp',
  };

  const noBanco = paraBanco(dados);
  assert.deepEqual(noBanco, {
    engenheiro_rt: 'Eng. Ana',
    engenheiro_rt_id: 'usuario-1',
    referencia_eap: '2.1.4',
    metodo_2fa: 'otp',
  });
  assert.deepEqual(doBanco(noBanco), dados);
});

test('mantém a conversão automática nos outros campos', () => {
  assert.deepEqual(paraBanco({ atualizadoEm: 'agora' }), { atualizado_em: 'agora' });
  assert.deepEqual(doBanco({ atualizado_em: 'agora' }), { atualizadoEm: 'agora' });
});
