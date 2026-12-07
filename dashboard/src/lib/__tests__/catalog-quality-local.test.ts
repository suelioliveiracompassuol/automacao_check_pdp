import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLocalCatalogQuality } from '../catalog-quality-local';
import { makeCatalogQualityReport } from '@/test/fixtures';

describe('readLocalCatalogQuality', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-quality-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('no dev, lê a análise local da operação', () => {
    const report = makeCatalogQualityReport();
    fs.writeFileSync(path.join(dir, 'natura-BR.quality.json'), JSON.stringify(report));
    expect(readLocalCatalogQuality('natura-BR', { dir, env: 'development' })).toEqual(report);
  });

  it('fora do dev nunca lê (o build não pode levar o feed para o HTML público)', () => {
    fs.writeFileSync(
      path.join(dir, 'natura-BR.quality.json'),
      JSON.stringify(makeCatalogQualityReport()),
    );
    expect(readLocalCatalogQuality('natura-BR', { dir, env: 'production' })).toBeNull();
    expect(readLocalCatalogQuality('natura-BR', { dir, env: 'test' })).toBeNull();
  });

  it('sem arquivo ou com arquivo ilegível, volta null', () => {
    expect(readLocalCatalogQuality('natura-BR', { dir, env: 'development' })).toBeNull();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fs.writeFileSync(path.join(dir, 'natura-BR.quality.json'), '{ quebrado');
    expect(readLocalCatalogQuality('natura-BR', { dir, env: 'development' })).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('usa o NODE_ENV por padrão (test nos testes)', () => {
    expect(readLocalCatalogQuality('natura-BR', { dir })).toBeNull();
  });
});
