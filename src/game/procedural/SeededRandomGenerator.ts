export class SeededRandomGenerator {
  private _seed: number;
  private _state: number;

  constructor(seed: number | string) {
    if (typeof seed === 'string') {
      this._seed = this.hashString(seed);
    } else {
      this._seed = seed >>> 0;
    }
    this._state = this._seed;
  }

  private hashString(str: string): number {
    let hash = 0x811C9DC5;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return hash >>> 0;
  }

  getSeed(): number {
    return this._seed;
  }

  tweakRandom(change: number = 0): number {
    this._state = (Math.imul(this._state, 0x41C64E6D) + 0x3039 + change) >>> 0;
    return this._state;
  }

  next(): number {
    return this.tweakRandom() / 0x100000000;
  }

  nextInt(min: number, max: number): number {
    if (max <= min) return min;
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  nextBoolean(): boolean {
    return (this.tweakRandom() & 0x80000000) !== 0;
  }

  choice<T>(array: readonly T[]): T {
    return array[this.nextInt(0, array.length - 1)];
  }

  weightedChoice<T>(items: Array<{ item: T; weight: number }>): T {
    const totalWeight = items.reduce((sum, entry) => sum + Math.max(0, entry.weight), 0);
    if (totalWeight <= 0) return items[0].item;
    let roll = this.next() * totalWeight;
    for (const entry of items) {
      roll -= Math.max(0, entry.weight);
      if (roll <= 0) return entry.item;
    }
    return items[items.length - 1].item;
  }

  sample<T>(array: readonly T[], count: number): T[] {
    const copy = [...array];
    const result: T[] = [];
    const target = Math.min(count, copy.length);
    for (let i = 0; i < target; i++) {
      const idx = this.nextInt(0, copy.length - 1);
      result.push(copy.splice(idx, 1)[0]);
    }
    return result;
  }

  nextGaussian(mean: number = 0, stdDev: number = 1): number {
    let u1 = 0;
    let u2 = 0;
    while (u1 === 0) u1 = this.next();
    while (u2 === 0) u2 = this.next();
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
    return z0 * stdDev + mean;
  }

  setSeed(seed: number | string): void {
    if (typeof seed === 'string') {
      this._seed = this.hashString(seed);
    } else {
      this._seed = seed >>> 0;
    }
    this._state = this._seed;
  }
}

export class MarketRandom extends SeededRandomGenerator {
  nextPriceFluctuation(basePrice: number, volatility: number): number {
    const fluctuation = this.nextGaussian(0, volatility);
    return Math.max(0.1, basePrice + fluctuation);
  }

  nextCommodityQuantity(average: number, variance: number): number {
    const quantity = Math.max(0, this.nextGaussian(average, variance));
    return Math.round(quantity);
  }
}

export class NameRandom extends SeededRandomGenerator {
  static readonly SYLLABLES: readonly string[] = [
    'ar', 'be', 'ce', 'de', 'er', 'fa', 'ga', 'ha',
    'ir', 'ja', 'ka', 'la', 'ma', 'na', 'or', 'pa',
    'qu', 'ra', 'sa', 'ta', 'ur', 'va', 'wa', 'xe',
    'ya', 'ze', 'an', 'en', 'in', 'on', 'un', 'is'
  ];
}
