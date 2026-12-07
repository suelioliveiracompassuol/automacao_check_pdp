import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLocalMerchantFeedReport } from '../merchant-feed-local';
import { makeMerchantFeedReport } from '@/test/fixtures';

describe('readLocalMerchantFeedReport', () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'merchant-feed-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('no dev, lê a análise local da operação', () => {
    const report = makeMerchantFeedReport();
    fs.writeFileSync(path.join(dir, 'natura-BR.json'), JSON.stringify(report));
    expect(readLocalMerchantFeedReport('natura-BR', { dir, env: 'development' })).toEqual(report);
  });

  it('fora do dev nunca lê (o build não pode levar o feed para o HTML público)', () => {
    fs.writeFileSync(path.join(dir, 'natura-BR.json'), JSON.stringify(makeMerchantFeedReport()));
    expect(readLocalMerchantFeedReport('natura-BR', { dir, env: 'production' })).toBeNull();
    expect(readLocalMerchantFeedReport('natura-BR', { dir, env: 'test' })).toBeNull();
  });

  it('sem arquivo ou com arquivo ilegível, volta null', () => {
    expect(readLocalMerchantFeedReport('natura-BR', { dir, env: 'development' })).toBeNull();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fs.writeFileSync(path.join(dir, 'natura-BR.json'), '{ quebrado');
    expect(readLocalMerchantFeedReport('natura-BR', { dir, env: 'development' })).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('usa o NODE_ENV por padrão (test nos testes)', () => {
    expect(readLocalMerchantFeedReport('natura-BR', { dir })).toBeNull();
  });
});
