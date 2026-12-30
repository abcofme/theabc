import test from 'node:test';
import assert from 'node:assert/strict';
import { nightStory, promptFor, selectAnswer } from '../src/features/path/night/story.js';
import { readStandLink } from '../src/navigation/routes.js';

test('обе игры открываются над дневником, явная вкладка сохраняется', () => {
  for (const game of ['night','yarn']) {
    assert.equal(readStandLink('?activity='+game).tab,'diary');
    assert.equal(readStandLink('?demo='+game).tab,'diary');
    assert.equal(readStandLink('?activity='+game+'&tab=reports').tab,'reports');
  }
});

test('готовые варианты складываются в запись без вопросов, очков и выдуманных ответов', () => {
  const opening=selectAnswer([],0,0);
  assert.equal(nightStory(opening),'Перед сном думаю о работе.');
  const two=selectAnswer(opening,1,0);
  const all=selectAnswer(two,2,0);
  assert.equal(nightStory(all),'Перед сном думаю о работе.\nДо утра отложу переписку.\nУтром начну с прогулки.');
  assert.equal(nightStory(selectAnswer([],0,-1,'   ')),'');
  assert.equal(nightStory(selectAnswer(opening,2,0)),nightStory(opening));
});

test('положительное воспоминание, своя фраза и правки соседних ответов', () => {
  const one=selectAnswer([],0,3);
  assert.equal(promptFor(1,one[0].choice).title,'Что хочется запомнить?');
  const two=selectAnswer(one,1,-1,'  Снег в свете фонаря!  ');
  const all=selectAnswer(two,2,-1,'Утром хочу побыть наедине с собой.');
  const edited=selectAnswer(all,0,-1,'Долго гуляли.');
  assert.equal(nightStory(edited),'Долго гуляли.\nСнег в свете фонаря!\nУтром хочу побыть наедине с собой.');
  assert.equal(two[0].choice,3);
  assert.equal(nightStory(all).includes('Долго гуляли.'),false);
  assert.notEqual(promptFor(1,edited[0].choice).title,promptFor(1,3).title);
});

test('при смене темы номер кнопки из прежнего набора не меняет смысл ответа', ()=>{
  const two=selectAnswer(selectAnswer([],0,0),1,0);
  const changed=selectAnswer(two,0,3);
  assert.deepEqual(changed[1],{choice:-1,text:'До утра отложу переписку.'});
});
