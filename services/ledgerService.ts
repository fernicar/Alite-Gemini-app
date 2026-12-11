/**
 * Commander Financial Ledger Service
 * Tracks all credit exchanges across commodities, dockside engineering, outfitting,
 * shipyard purchases, GalCop legal fines, mission payouts, bounties, and station ops.
 */

export type LedgerEntryType =
  | 'BUY'
  | 'SELL'
  | 'REFUEL'
  | 'REPAIR'
  | 'ORDNANCE'
  | 'OUTFITTING'
  | 'SHIPYARD'
  | 'FINE'
  | 'MISSION'
  | 'BOUNTY'
  | 'OPS';

export type LedgerCategory = 'MARKET' | 'SERVICES' | 'SHIP_GEAR' | 'CONTRACTS';

export interface TradeLogEntry {
  id: string;
  timestamp: number;
  systemId: number;
  systemName: string;
  type: LedgerEntryType;
  category: LedgerCategory;
  /** Signed credit change: positive for income, negative for expense */
  creditDelta: number;
  /** Primary label (commodity name, equipment name, service name, etc.) */
  commodity: string;
  /** Human-readable transaction detail */
  detail?: string;
  quantity: number;
  pricePerUnit: number;
  /** Absolute credit magnitude of the transaction */
  totalValue: number;
  profit?: number;
}

export interface RecordTransactionInput {
  systemId?: number;
  systemName?: string;
  type: LedgerEntryType;
  category?: LedgerCategory;
  creditDelta: number;
  commodity: string;
  detail?: string;
  quantity?: number;
  pricePerUnit?: number;
  totalValue?: number;
  profit?: number;
}

const MAX_ENTRIES = 120;

function inferCategory(type: LedgerEntryType): LedgerCategory {
  switch (type) {
    case 'BUY':
    case 'SELL':
      return 'MARKET';
    case 'REFUEL':
    case 'REPAIR':
    case 'ORDNANCE':
    case 'FINE':
    case 'OPS':
      return 'SERVICES';
    case 'OUTFITTING':
    case 'SHIPYARD':
      return 'SHIP_GEAR';
    case 'MISSION':
    case 'BOUNTY':
      return 'CONTRACTS';
  }
}

class LedgerService {
  private entries: TradeLogEntry[] = [];
  private subscribers: (() => void)[] = [];

  public subscribe(callback: () => void): () => void {
    this.subscribers.push(callback);
    return () => {
      this.subscribers = this.subscribers.filter(cb => cb !== callback);
    };
  }

  private notify() {
    this.subscribers.forEach(cb => cb());
  }

  public record(input: RecordTransactionInput): TradeLogEntry {
    const absValue = Math.round(
      input.totalValue !== undefined ? Math.abs(input.totalValue) : Math.abs(input.creditDelta)
    );
    const entry: TradeLogEntry = {
      id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: Date.now(),
      systemId: input.systemId ?? -1,
      systemName: input.systemName || 'Station',
      type: input.type,
      category: input.category ?? inferCategory(input.type),
      creditDelta: Math.round(input.creditDelta),
      commodity: input.commodity,
      detail: input.detail,
      quantity: input.quantity ?? 1,
      pricePerUnit: Math.round(input.pricePerUnit ?? absValue),
      totalValue: absValue,
      profit: input.profit !== undefined ? Math.round(input.profit) : undefined,
    };

    this.entries = [entry, ...this.entries].slice(0, MAX_ENTRIES);
    this.notify();
    return entry;
  }

  public getEntries(): TradeLogEntry[] {
    return this.entries;
  }

  public restore(savedEntries?: TradeLogEntry[] | null) {
    if (!Array.isArray(savedEntries)) {
      this.entries = [];
      this.notify();
      return;
    }

    // Normalize any legacy entries that might lack category or creditDelta
    this.entries = savedEntries.slice(0, MAX_ENTRIES).map(raw => {
      const type: LedgerEntryType = raw.type || 'BUY';
      const totalValue = Math.abs(raw.totalValue ?? 0);
      const creditDelta =
        typeof raw.creditDelta === 'number'
          ? raw.creditDelta
          : type === 'SELL' || type === 'MISSION' || type === 'BOUNTY'
          ? totalValue
          : -totalValue;
      return {
        ...raw,
        type,
        category: raw.category ?? inferCategory(type),
        creditDelta,
        totalValue,
      };
    });
    this.notify();
  }

  public reset() {
    this.entries = [];
    this.notify();
  }
}

export const ledgerService = new LedgerService();
