import test from 'node:test';
import assert from 'node:assert/strict';
import { montarUploadFoto } from '../src/services/api/upload.js';
import { fonteDaFoto } from '../src/services/api/foto-url.js';

test('abre foto protegida com URL completa e sessão atual', () => {
  assert.deepEqual(fonteDaFoto('/api/v1/rdos/rdo-1/fotos/foto-1/arquivo', 'token-atual', 'https://api.exemplo.com/api/v1'), {
    uri: 'https://api.exemplo.com/api/v1/rdos/rdo-1/fotos/foto-1/arquivo',
    headers: { Authorization: 'Bearer token-atual' },
  });
});

test('foto local não recebe cabeçalho de sessão', () => {
  assert.deepEqual(fonteDaFoto('file:///foto.jpg', 'token-atual', 'https://api.exemplo.com/api/v1'), {
    uri: 'file:///foto.jpg',
  });
});

test('envia a localização e o tipo original da foto', async () => {
  const FormDataOriginal = globalThis.FormData;
  class FormDataFalso {
    campos = [];
    append(...campo) { this.campos.push(campo); }
  }
  globalThis.FormData = FormDataFalso;

  try {
    const corpo = await montarUploadFoto({
      uri: 'file:///foto.heic',
      nome: 'foto.heic',
      mimeType: 'image/heic',
      coordenada: { lat: -3.72, lng: -38.52, precisao: 8 },
    }, { web: false });

    assert.ok(corpo.campos.some(([nome, valor]) => nome === 'latitude' && valor === '-3.72'));
    assert.ok(corpo.campos.some(([nome, valor]) => nome === 'longitude' && valor === '-38.52'));
    const arquivo = corpo.campos.find(([nome]) => nome === 'arquivo')[1];
    assert.equal(arquivo.name, 'foto.heic');
    assert.equal(arquivo.type, 'image/heic');
  } finally {
    globalThis.FormData = FormDataOriginal;
  }
});
