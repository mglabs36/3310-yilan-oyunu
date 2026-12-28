// Oyun kuralları. Ekran, ses ve tarayıcıdan bağımsızdır; test/game.test.js bunu sınar.

export const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const POINTS = { food: 10, bonus: 50 };
export const BONUS_EVERY = 5; // her 5 normal yemde bir bonus çıkar
export const BONUS_LIFETIME = 5000; // ms

const START_LENGTH = 4;
const MAX_QUEUED_TURNS = 2;
const MAX_FRAME = 250; // ms; donma sonrası yılanın sıçramasını önler
const FASTEST_STEP = 50; // ms
const BASE_STEP = { easy: 155, normal: 125, hard: 95 };

const same = (a, b) => a.x === b.x && a.y === b.y;

export class Game {
  /**
   * @param {{cols:number, rows:number, walls?:boolean, difficulty?:string,
   *          random?:() => number, onEvent?:(type:string, data?:object) => void}} options
   */
  constructor({ cols, rows, walls = false, difficulty = 'normal', random = Math.random, onEvent = () => {} }) {
    this.cols = cols;
    this.rows = rows;
    this.walls = walls;
    this.difficulty = difficulty;
    this.random = random;
    this.emit = onEvent;

    const y = Math.floor(rows / 2);
    const headX = Math.min(7, cols - 2);
    this.snake = Array.from({ length: START_LENGTH }, (_, i) => ({ x: headX - i, y }));
    this.dir = DIRECTIONS.right;
    this.turns = [];
    this.vacated = null; // kuyruğun son boşalttığı hücre (akıcı çizim için)
    this.swallowed = []; // yutulan yemin gövdede şişkin göründüğü hücreler
    this.score = 0;
    this.eaten = 0;
    this.bonus = null;
    this.bonusLeft = 0;
    this.elapsed = 0; // son adımdan beri geçen süre
    this.over = false;
    this.food = this.emptyCell();
  }

  /** Bir adımın süresi. Her 50 puanda 5 ms kısalır. */
  get stepTime() {
    const base = BASE_STEP[this.difficulty] ?? BASE_STEP.normal;
    return Math.max(FASTEST_STEP, base - Math.floor(this.score / 50) * 5);
  }

  /** Şu anki adımın ne kadarı tamamlandı (0–1). */
  get progress() {
    return this.over ? 1 : Math.min(1, this.elapsed / this.stepTime);
  }

  get plannedDir() {
    return this.turns.at(-1) ?? this.dir;
  }

  /** Yönü sıraya alır; ters yön ve aynı yön yok sayılır. */
  steer(dir) {
    const from = this.plannedDir;
    const sameAxis = (dir.x === 0) === (from.x === 0);
    if (sameAxis || this.turns.length >= MAX_QUEUED_TURNS) return false;
    this.turns.push(dir);
    return true;
  }

  /** 1 tuşu: yatay giderken yukarı, dikey giderken sola. */
  steerUpLeft() {
    return this.steer(this.plannedDir.x === 0 ? DIRECTIONS.left : DIRECTIONS.up);
  }

  /** 9 tuşu: yatay giderken aşağı, dikey giderken sağa. */
  steerDownRight() {
    return this.steer(this.plannedDir.x === 0 ? DIRECTIONS.right : DIRECTIONS.down);
  }

  advance(ms) {
    if (this.over) return;
    const dt = Math.min(ms, MAX_FRAME);
    if (this.bonus) {
      this.bonusLeft -= dt;
      if (this.bonusLeft <= 0) this.clearBonus();
    }
    this.elapsed += dt;
    while (!this.over && this.elapsed >= this.stepTime) {
      this.elapsed -= this.stepTime;
      this.step();
    }
  }

  step() {
    this.dir = this.turns.shift() ?? this.dir;
    const head = { x: this.snake[0].x + this.dir.x, y: this.snake[0].y + this.dir.y };
    const outside = head.x < 0 || head.y < 0 || head.x >= this.cols || head.y >= this.rows;
    if (outside && this.walls) return this.finish('die');
    head.x = (head.x + this.cols) % this.cols;
    head.y = (head.y + this.rows) % this.rows;

    const ateFood = this.food !== null && same(head, this.food);
    const ateBonus = this.bonus !== null && same(head, this.bonus);
    const grows = ateFood || ateBonus;

    // Uzamıyorsa kuyruk bu adımda yerinden çekilir, o hücreye girilebilir.
    const obstacles = grows ? this.snake : this.snake.slice(0, -1);
    if (obstacles.some((cell) => same(cell, head))) return this.finish('die');

    this.snake.unshift(head);
    this.vacated = grows ? null : this.snake.pop();
    this.swallowed = this.swallowed.filter((cell) => this.snake.some((part) => same(part, cell)));
    if (grows) this.swallowed.push(head);

    if (ateFood) this.eatFood(head);
    else if (ateBonus) this.eatBonus(head);
  }

  eatFood(at) {
    this.score += POINTS.food;
    this.eaten += 1;
    this.food = this.emptyCell();
    if (!this.food) {
      this.emit('eat', { at, points: POINTS.food });
      this.finish('win');
      return;
    }
    if (this.eaten % BONUS_EVERY === 0) {
      this.bonus = this.emptyCell();
      this.bonusLeft = this.bonus ? BONUS_LIFETIME : 0;
    }
    this.emit('eat', { at, points: POINTS.food });
  }

  eatBonus(at) {
    this.score += POINTS.bonus;
    this.clearBonus();
    this.emit('bonus', { at, points: POINTS.bonus });
  }

  clearBonus() {
    this.bonus = null;
    this.bonusLeft = 0;
  }

  finish(type) {
    this.over = true;
    this.emit(type);
  }

  /** Yılan, yem ve bonus dışında rastgele bir hücre; yer yoksa null. */
  emptyCell() {
    const taken = new Set([...this.snake, this.food, this.bonus].filter(Boolean).map((c) => c.y * this.cols + c.x));
    const free = [];
    for (let i = 0; i < this.cols * this.rows; i++) if (!taken.has(i)) free.push(i);
    if (!free.length) return null;
    const i = free[Math.floor(this.random() * free.length)];
    return { x: i % this.cols, y: Math.floor(i / this.cols) };
  }
}
