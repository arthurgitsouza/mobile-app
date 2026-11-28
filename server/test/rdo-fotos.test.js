import test from 'node:test';
import assert from 'node:assert/strict';
import { fotoParaApi } from '../src/rotas/rdo-service.js';

test('devolve coordenadas de foto no formato que o app lê, inclusive zero', () => {
  const foto = fotoParaApi({
    id: 'foto-1', rdo_id: 'rdo-1', numero: 1, legenda: 'Fachada', local: 'Obra',
    latitude: 0, longitude: -38.52, autor_id: 'usuario-1', data_hora: '2026-11-28T12:00:00.000Z',
    largura: 1200, altura: 800, compressao: 80,
  }, 'rdo-1');

  assert.deepEqual(foto.coordenada, { lat: 0, lng: -38.52 });
});
