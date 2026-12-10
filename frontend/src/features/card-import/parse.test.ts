import { describe, expect, it } from 'vitest';
import { groupFiles, htmlToText, parseCardText } from './parse';

describe('parseCardText: P:/R:', () => {
  it('lê perguntas e respostas, com título solto, CRLF e “R;”', () => {
    const text =
      '\uFEFFGOVERNANÇA DE TEC.\r\n\r\nP: O que é CI?\r\n\r\nR: Integração contínua.\r\n\r\n' +
      'P: Em que momento ocorre o teste?\r\n\r\nR; Depois da integração.\r\n';
    expect(parseCardText(text)).toEqual({
      format: 'qa',
      cards: [
        { front: 'O que é CI?', back: 'Integração contínua.' },
        { front: 'Em que momento ocorre o teste?', back: 'Depois da integração.' },
      ],
      problems: [],
    });
  });

  it('junta linhas de continuação e aponta o que ficou sem par', () => {
    const text = 'P: Liste\nR: a\nb\n\nc\nP: Sem resposta\nP: ok\nR: sim\nR: sobrando';
    const r = parseCardText(text);
    expect(r.cards).toEqual([
      { front: 'Liste', back: 'a\nb\nc' },
      { front: 'ok', back: 'sim' },
    ]);
    expect(r.problems).toEqual([
      { line: 6, text: 'Sem resposta' },
      { line: 9, text: 'sobrando' },
    ]);
  });
});

describe('parseCardText: exportação do Anki', () => {
  it('lê o cabeçalho, ignora colunas extras e limpa o HTML', () => {
    const text = [
      '#separator:tab',
      '#html:true',
      '#guid column:1',
      '#tags column:4',
      'abc\tcat<br>gato?\t<div>gato &amp; felino</div>\tingles',
      'def\t"com ""aspas""\ne quebra"\tverso\t',
      'ghi\tsó frente\t\t',
    ].join('\n');
    const r = parseCardText(text);
    expect(r.format).toBe('anki');
    expect(r.cards).toEqual([
      { front: 'cat\ngato?', back: 'gato & felino' },
      { front: 'com "aspas"\ne quebra', back: 'verso' },
    ]);
    expect(r.problems).toEqual([{ line: 8, text: 'só frente' }]);
  });

  it('aceita texto separado por tab sem cabeçalho e outro separador declarado', () => {
    expect(parseCardText('dog\tcachorro\n').cards).toEqual([{ front: 'dog', back: 'cachorro' }]);
    expect(parseCardText('#separator:Semicolon\nsol;sun\n').cards).toEqual([{ front: 'sol', back: 'sun' }]);
  });

  it('texto sem formato reconhecido não vira cartão', () => {
    expect(parseCardText('só um texto qualquer')).toEqual({ format: 'unknown', cards: [], problems: [] });
  });

  it('converte entidades numéricas', () => {
    expect(htmlToText('a&nbsp;&#233;&#x21;')).toBe('a é!');
  });
});

describe('groupFiles', () => {
  it('pasta vira tópico com um deck juntando os arquivos, em ordem natural', () => {
    const { groups, reports } = groupFiles([
      { path: 'TCE-GO/DevOps/devops-10.txt', text: 'P: c\nR: 3' },
      { path: 'TCE-GO/DevOps/devops-02.txt', text: 'P: b\nR: 2' },
      { path: 'TCE-GO/LGPD/lgpd.txt', text: 'P: d\nR: 4' },
      { path: 'TCE-GO/vazio.txt', text: 'nada aqui' },
    ]);
    expect(groups.map((g) => [g.topics, g.deck, g.cards.map((c) => c.front)])).toEqual([
      [['TCE-GO', 'DevOps'], 'DevOps', ['b', 'c']],
      [['TCE-GO', 'LGPD'], 'LGPD', ['d']],
    ]);
    expect(reports.find((r) => r.path === 'TCE-GO/vazio.txt')?.format).toBe('unknown');
  });

  it('arquivo solto vira um deck com o nome do arquivo', () => {
    const { groups } = groupFiles([{ path: 'Inglês::Vocab.txt', text: 'cat\tgato' }]);
    expect(groups).toEqual([
      { topics: [], deck: 'Inglês::Vocab', cards: [{ front: 'cat', back: 'gato' }], files: ['Inglês::Vocab.txt'] },
    ]);
  });
});
