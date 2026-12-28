import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BONUS_LIFETIME, DIRECTIONS, Game } from '../js/game.js';

const create = (options = {}) => {
  const events = [];
  const game = new Game({ cols: 20, rows: 20, random: () => 0, onEvent: (type) => events.push(type), ...options });
  return { game, events };
};
const feed = (game) => {
  const { x, y } = game.snake[0];
  game.food = { x: x + game.dir.x, y: y + game.dir.y };
  game.step();
};

test('yılan ilerler, boyu değişmez', () => {
  const { game } = create();
  const { x, y } = game.snake[0];
  game.step();
  assert.deepEqual(game.snake[0], { x: x + 1, y });
  assert.equal(game.snake.length, 4);
});

test('yem 10 puan verir ve uzatır', () => {
  const { game, events } = create();
  feed(game);
  assert.equal(game.score, 10);
  assert.equal(game.snake.length, 5);
  assert.deepEqual(events, ['eat']);
});

test('beşinci yemde bonus çıkar, 50 puan verir', () => {
  const { game, events } = create();
  for (let i = 0; i < 5; i++) feed(game);
  assert.ok(game.bonus);
  const { x, y } = game.snake[0];
  game.bonus = { x: x + 1, y };
  game.step();
  assert.equal(game.score, 100);
  assert.equal(game.bonus, null);
  assert.equal(events.at(-1), 'bonus');
});

test('alınmayan bonus süresi dolunca kaybolur', () => {
  const { game } = create();
  game.bonus = { x: 0, y: 19 };
  game.bonusLeft = BONUS_LIFETIME;
  for (let ms = 0; ms < BONUS_LIFETIME; ms += 100) game.advance(100);
  assert.equal(game.bonus, null);
});

test('duvarsız modda karşı kenardan çıkar, duvarlı modda oyun biter', () => {
  const open = create().game;
  for (let i = 0; i < 13; i++) open.step();
  assert.equal(open.snake[0].x, 0);
  assert.equal(open.over, false);

  const { game, events } = create({ walls: true });
  for (let i = 0; i < 13; i++) game.step();
  assert.equal(game.over, true);
  assert.deepEqual(events, ['die']);
});

test('ters yöne dönülmez, en çok iki dönüş sıraya girer', () => {
  const { game } = create();
  assert.equal(game.steer(DIRECTIONS.left), false);
  assert.equal(game.steer(DIRECTIONS.up), true);
  assert.equal(game.steer(DIRECTIONS.down), false);
  assert.equal(game.steer(DIRECTIONS.left), true);
  assert.equal(game.steer(DIRECTIONS.down), false);
});

test('1 yukarı/sola, 9 aşağı/sağa döndürür', () => {
  const { game } = create();
  game.steerUpLeft();
  assert.equal(game.plannedDir, DIRECTIONS.up);
  game.steerUpLeft();
  assert.equal(game.plannedDir, DIRECTIONS.left);
  game.step();
  game.step();
  game.steerDownRight();
  assert.equal(game.plannedDir, DIRECTIONS.down);
  game.steerDownRight();
  assert.equal(game.plannedDir, DIRECTIONS.right);
});

test('kendine çarpınca biter, boşalan kuyruk hücresine girebilir', () => {
  const { game } = create();
  const square = ['up', 'left', 'down', 'right'];
  for (const name of [...square, ...square]) {
    game.steer(DIRECTIONS[name]);
    game.step();
  }
  assert.equal(game.over, false);

  feed(game);
  for (const name of ['up', 'left', 'down']) {
    game.steer(DIRECTIONS[name]);
    game.step();
  }
  assert.equal(game.over, true);
});

test('hız puanla artar, 50 ms altına inmez, ilk sürümle aynı kalır', () => {
  const { game } = create();
  assert.equal(game.stepTime, 125);
  game.score = 120;
  assert.equal(game.stepTime, 115);
  game.score = 9000;
  assert.equal(game.stepTime, 50);
  assert.equal(create({ difficulty: 'easy' }).game.stepTime, 155);
  assert.equal(create({ difficulty: 'hard' }).game.stepTime, 95);
});

test('alan dolunca oyun çökmeden kazanılır', () => {
  const { game, events } = create({ cols: 5, rows: 1 });
  while (!game.over) game.step();
  assert.equal(game.snake.length, 5);
  assert.deepEqual(events, ['eat', 'win']);
});
