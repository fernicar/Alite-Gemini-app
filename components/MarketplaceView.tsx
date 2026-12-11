import React, { useState, useEffect, useMemo } from 'react';
import { Ship, StarSystem, MarketGood, CargoItem, CommodityCategory } from '../types';
import { marketService, ManipulationStrategy } from '../services/marketService';
import { ledgerService, LedgerCategory, LedgerEntryType, TradeLogEntry } from '../services/ledgerService';
import { ShipStatusPanel } from './ShipStatusPanel';
import { COMMODITIES } from '../data/commodities';
import { audioService } from '../services/audioService';
import { tradeRouteGenerator } from '../src/game/procedural/TradeRouteGenerator';
import { getGalaxy } from '../services/galaxyService';

type MarketTab = 'COMMODITIES' | 'ROUTES' | 'HISTORY_OPS';
type LedgerFilter = 'ALL' | LedgerCategory;

const LEDGER_FILTERS: { id: LedgerFilter; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'MARKET', label: 'Market' },
  { id: 'SERVICES', label: 'Services' },
  { id: 'SHIP_GEAR', label: 'Ship & Gear' },
  { id: 'CONTRACTS', label: 'Bounties & Missions' },
];

const LEDGER_TYPE_META: Record<LedgerEntryType, { label: string; className: string }> = {
  BUY: { label: 'BUY', className: 'bg-amber-950/80 text-amber-300 border-amber-500/40' },
  SELL: { label: 'SELL', className: 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40' },
  REFUEL: { label: 'FUEL', className: 'bg-cyan-950/80 text-cyan-300 border-cyan-500/40' },
  REPAIR: { label: 'REPAIR', className: 'bg-teal-950/80 text-teal-300 border-teal-500/40' },
  ORDNANCE: { label: 'MISSILE', className: 'bg-orange-950/80 text-orange-300 border-orange-500/40' },
  OUTFITTING: { label: 'OUTFIT', className: 'bg-purple-950/80 text-purple-300 border-purple-500/40' },
  SHIPYARD: { label: 'SHIP', className: 'bg-blue-950/80 text-blue-300 border-blue-500/40' },
  FINE: { label: 'FINE', className: 'bg-red-950/80 text-red-300 border-red-500/40' },
  MISSION: { label: 'CONTRACT', className: 'bg-indigo-950/80 text-indigo-300 border-indigo-500/40' },
  BOUNTY: { label: 'BOUNTY', className: 'bg-lime-950/80 text-lime-300 border-lime-500/40' },
  OPS: { label: 'OPS', className: 'bg-fuchsia-950/80 text-fuchsia-300 border-fuchsia-500/40' },
};

const CATEGORIES: ('All' | CommodityCategory)[] = [
  'All',
  'Consumer Goods',
  'Industrial Goods',
  'Raw Materials',
  'Technology',
  'Luxury',
  'Military',
];

const MiniSparkline: React.FC<{ data?: number[]; trend?: MarketGood['trend'] }> = ({ data, trend }) => {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = Math.max(1, max - min);
  const points = data
    .map((v, idx) => {
      const x = (idx / (data.length - 1)) * 44;
      const y = 14 - ((v - min) / span) * 12;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const stroke = trend === 'BULLISH' ? '#34d399' : trend === 'BEARISH' ? '#f87171' : '#38bdf8';
  return (
    <svg width="46" height="16" className="inline-block align-middle">
      <polyline fill="none" stroke={stroke} strokeWidth="1.5" points={points} />
    </svg>
  );
};

const MarketplaceView: React.FC<{
  currentSystem: StarSystem;
  ship: Ship;
  onReturnToStation: () => void;
}> = ({ currentSystem, ship, onReturnToStation }) => {
  const [activeTab, setActiveTab] = useState<MarketTab>('COMMODITIES');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CommodityCategory>('All');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('ALL');
  const [ledgerEntries, setLedgerEntries] = useState<TradeLogEntry[]>(() => ledgerService.getEntries());
  const [marketData, setMarketData] = useState<MarketGood[]>([]);
  const [selectedCommodity, setSelectedCommodity] = useState<MarketGood | null>(null);
  const [tradeQuantity, setTradeQuantity] = useState<number>(1);
  const [error, setError] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [opsLog, setOpsLog] = useState<string>('');

  useEffect(() => {
    setLedgerEntries(ledgerService.getEntries());
    return ledgerService.subscribe(() => {
      setLedgerEntries(ledgerService.getEntries());
    });
  }, []);

  useEffect(() => {
    setMarketData(marketService.getMarketData(currentSystem));
    setSelectedCommodity(null);
    setError('');
    setStatusMessage('');
  }, [currentSystem]);

  const shocks = useMemo(() => marketService.getSystemShocks(currentSystem), [currentSystem, marketData]);
  const arbitrageDeals = useMemo(
    () => marketService.getArbitrageOpportunities(currentSystem, ship.fuel),
    [currentSystem, ship.fuel, marketData]
  );
  const tradeRoutes = useMemo(() => {
    const galaxy = getGalaxy(currentSystem.galaxyIndex ?? 0);
    return tradeRouteGenerator.getRoutesForSystem(galaxy, currentSystem.id, currentSystem.galaxyIndex ?? 0);
  }, [currentSystem]);

  const filteredLedger = useMemo(() => {
    if (ledgerFilter === 'ALL') return ledgerEntries;
    return ledgerEntries.filter(entry => entry.category === ledgerFilter);
  }, [ledgerEntries, ledgerFilter]);

  const filteredMarket = useMemo(() => {
    if (categoryFilter === 'All') return marketData;
    return marketData.filter(item => item.category === categoryFilter);
  }, [marketData, categoryFilter]);

  const handleSelectCommodity = (commodity: MarketGood) => {
    audioService.playUIClick();
    setSelectedCommodity(commodity);
    setTradeQuantity(1);
    setError('');
    setStatusMessage('');
  };

  const handleSelectFromCargo = (cargoItem: CargoItem) => {
    const marketItem = marketData.find(item => item.name === cargoItem.name);
    if (marketItem) {
      handleSelectCommodity(marketItem);
    } else {
      setSelectedCommodity(null);
      setError(`This station does not trade ${cargoItem.name}.`);
    }
  };

  const handleSellAllFromCargo = (cargoItem: CargoItem) => {
    const liveItem = ship.cargo.find(c => c.name === cargoItem.name);
    const qty = liveItem?.quantity ?? cargoItem.quantity;
    if (qty <= 0) return;

    setError('');
    setStatusMessage('');

    const result = marketService.sellCommodity(currentSystem, cargoItem.name, qty);
    if (result.success && result.market) {
      audioService.playSellSound();
      setMarketData(result.market);
      const updatedCommodity = result.market.find(c => c.name === cargoItem.name);
      setSelectedCommodity(updatedCommodity || null);
      setTradeQuantity(1);
      if (typeof result.profit === 'number') {
        const sign = result.profit >= 0 ? '+' : '';
        setStatusMessage(`Sold all ${qty}x ${cargoItem.name} (${sign}${result.profit.toLocaleString()} © net P&L)`);
      } else {
        setStatusMessage(`Sold all ${qty}x ${cargoItem.name}`);
      }
    } else {
      setError(result.error || `Could not sell ${cargoItem.name}.`);
    }
  };

  const currentCargoMap = useMemo(() => {
    const cargoMap = new Map<string, CargoItem>();
    ship.cargo.forEach(item => cargoMap.set(item.name, item));
    return cargoMap;
  }, [ship.cargo]);

  const handleTrade = (type: 'buy' | 'sell') => {
    if (!selectedCommodity || tradeQuantity <= 0) {
      setError('Invalid selection or quantity.');
      return;
    }
    setError('');
    setStatusMessage('');

    const result =
      type === 'buy'
        ? marketService.buyCommodity(currentSystem, selectedCommodity.name, tradeQuantity)
        : marketService.sellCommodity(currentSystem, selectedCommodity.name, tradeQuantity);

    if (result.success && result.market) {
      if (type === 'buy') audioService.playBuySound();
      else audioService.playSellSound();

      setMarketData(result.market);
      const updatedCommodity = result.market.find(c => c.name === selectedCommodity.name);
      setSelectedCommodity(updatedCommodity || null);
      setTradeQuantity(1);
      if (type === 'sell' && 'profit' in result && typeof result.profit === 'number') {
        const sign = result.profit >= 0 ? '+' : '';
        setStatusMessage(`Sold ${tradeQuantity}x ${selectedCommodity.name} (${sign}${result.profit.toLocaleString()} © net P&L)`);
      } else {
        setStatusMessage(`Purchased ${tradeQuantity}x ${selectedCommodity.name}`);
      }
    } else {
      setError(result.error || 'Trade failed.');
    }
  };

  const maxTrade = (type: 'buy' | 'sell') => {
    if (!selectedCommodity) return 0;
    const commodityInfo = COMMODITIES.find(c => c.name === selectedCommodity.name);
    if (!commodityInfo) return 0;

    const currentWeight = ship.cargo.reduce((acc, item) => acc + item.quantity * item.weight, 0);

    if (type === 'buy') {
      const maxByCredits = selectedCommodity.buyPrice > 0 ? Math.floor(ship.credits / selectedCommodity.buyPrice) : 0;
      const maxBySpace = commodityInfo.weight > 0 ? Math.floor((ship.cargoCapacity - currentWeight) / commodityInfo.weight) : Infinity;
      const maxByStock = selectedCommodity.quantity;
      return Math.max(0, Math.min(maxByCredits, maxBySpace, maxByStock));
    } else {
      return currentCargoMap.get(selectedCommodity.name)?.quantity || 0;
    }
  };

  const handleManipulation = (strategy: ManipulationStrategy) => {
    const targetGood = selectedCommodity?.name || marketData[0]?.name;
    if (!targetGood) return;
    audioService.playUIClick();
    const res = marketService.executeMarketManipulation(currentSystem, targetGood, strategy);
    setOpsLog(res.message);
    if (res.success) {
      const refreshed = marketService.getMarketData(currentSystem);
      setMarketData(refreshed);
      const updated = refreshed.find(c => c.name === targetGood);
      if (updated) setSelectedCommodity(updated);
    }
  };

  return (
    <main className="grid flex-grow grid-cols-1 gap-4 p-4 min-h-0 lg:grid-cols-[1fr_350px] overflow-hidden">
      <section className="bg-black/60 rounded-lg border border-cyan-400/25 p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <div>
            <h2 className="font-orbitron text-xl text-cyan-300">
              Galactic Exchange: {currentSystem.stationName || `${currentSystem.name} Station`}
            </h2>
            <p className="text-xs text-slate-400">
              {currentSystem.economy} Economy • {currentSystem.government} • Tech Level {currentSystem.techLevel}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex bg-slate-900/80 border border-slate-700 rounded overflow-hidden text-xs font-orbitron">
              <button
                onClick={() => { audioService.playUIClick(); setActiveTab('COMMODITIES'); }}
                className={`px-3 py-1.5 transition ${activeTab === 'COMMODITIES' ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}
              >
                Market
              </button>
              <button
                onClick={() => { audioService.playUIClick(); setActiveTab('ROUTES'); }}
                className={`px-3 py-1.5 transition ${activeTab === 'ROUTES' ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}
              >
                Routes & Arbitrage
              </button>
              <button
                onClick={() => { audioService.playUIClick(); setActiveTab('HISTORY_OPS'); }}
                className={`px-3 py-1.5 transition ${activeTab === 'HISTORY_OPS' ? 'bg-cyan-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`}
              >
                Ledger & Ops
              </button>
            </div>
            <button
              onClick={() => { audioService.playUIClick(); onReturnToStation(); }}
              className="bg-orange-600 hover:bg-orange-500 text-white font-bold py-1.5 px-4 rounded transition duration-200 text-sm"
            >
              Return to Station
            </button>
          </div>
        </div>

        {/* Active Market Shock Banner */}
        {shocks.length > 0 && (
          <div className="bg-amber-950/50 border border-amber-500/40 rounded px-3 py-2 flex items-center justify-between text-xs">
            <div>
              <span className="font-orbitron text-amber-300 uppercase mr-2">Market Bulletin:</span>
              <span className="text-amber-100 font-semibold">{shocks[0].title}</span>
              <span className="text-amber-200/80 ml-2">— {shocks[0].description}</span>
            </div>
            <span className="font-mono text-amber-300 whitespace-nowrap ml-2">
              {Math.round((shocks[0].priceMultiplier - 1) * 100) > 0 ? '+' : ''}
              {Math.round((shocks[0].priceMultiplier - 1) * 100)}%
            </span>
          </div>
        )}

        {activeTab === 'COMMODITIES' && (
          <>
            {/* Category Filter Bar */}
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded text-xs transition ${
                    categoryFilter === cat
                      ? 'bg-cyan-500/30 text-cyan-200 border border-cyan-400/60'
                      : 'bg-slate-800/70 text-slate-400 border border-slate-700 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1.6fr_1fr] gap-4 flex-grow min-h-0 overflow-hidden">
              {/* Station Market */}
              <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700 flex flex-col min-h-0">
                <h3 className="font-orbitron text-sm text-orange-300 border-b border-orange-300/30 pb-1.5 mb-2">
                  Station Commodities ({filteredMarket.length})
                </h3>
                <div className="grid grid-cols-[1.4fr_55px_55px_70px_70px_56px] gap-x-2 text-[11px] font-mono text-gray-400 mb-1.5 px-2">
                  <span>Commodity</span>
                  <span className="text-right">Stock</span>
                  <span className="text-right">vs Avg</span>
                  <span className="text-right">Buy</span>
                  <span className="text-right">Sell</span>
                  <span className="text-right">Trend</span>
                </div>
                <div className="flex-grow overflow-y-auto pr-1 space-y-0.5">
                  {filteredMarket.map(item => {
                    const base = item.basePrice || item.buyPrice;
                    const diffPct = Math.round(((item.buyPrice - base) / Math.max(1, base)) * 100);
                    return (
                      <button
                        key={item.name}
                        onClick={() => handleSelectCommodity(item)}
                        className={`grid grid-cols-[1.4fr_55px_55px_70px_70px_56px] gap-x-2 items-center w-full text-left px-2 py-1.5 rounded transition text-xs ${
                          selectedCommodity?.name === item.name
                            ? 'bg-cyan-500/25 border border-cyan-400/50'
                            : 'hover:bg-slate-700/50 border border-transparent'
                        }`}
                      >
                        <span className="text-cyan-200 truncate flex items-center gap-1.5">
                          {item.name}
                          {item.illegal && (
                            <span className="text-[9px] px-1 py-0.2 bg-red-900/70 text-red-300 border border-red-500/40 rounded uppercase">
                              Illicit
                            </span>
                          )}
                        </span>
                        <span className="text-yellow-300 font-mono text-right">{item.quantity}</span>
                        <span className={`font-mono text-right ${diffPct <= -10 ? 'text-emerald-400' : diffPct >= 15 ? 'text-rose-400' : 'text-slate-400'}`}>
                          {diffPct > 0 ? `+${diffPct}%` : `${diffPct}%`}
                        </span>
                        <span className="text-red-300 font-mono text-right">{item.buyPrice}©</span>
                        <span className="text-emerald-300 font-mono text-right">{item.sellPrice}©</span>
                        <span className="text-right">
                          <MiniSparkline data={item.priceHistory} trend={item.trend} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ship Cargo */}
              <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700 flex flex-col min-h-0">
                <div className="flex items-baseline justify-between gap-2 border-b border-orange-300/30 pb-1.5 mb-2">
                  <h3 className="font-orbitron text-sm text-orange-300">
                    Ship Cargo Hold ({ship.cargo.reduce((a, b) => a + b.quantity * b.weight, 0).toFixed(1)}/{ship.cargoCapacity}T)
                  </h3>
                  <span className="text-[10px] font-mono text-slate-400">2x-click: sell all</span>
                </div>
                <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 text-[11px] font-mono text-gray-400 mb-1.5 px-2">
                  <span>Commodity</span>
                  <span className="text-right">Qty</span>
                  <span className="text-right">Est. P&L</span>
                </div>
                <div className="flex-grow overflow-y-auto pr-1 space-y-1">
                  {ship.cargo.length > 0 ? (
                    ship.cargo.map(item => {
                      const localItem = marketData.find(m => m.name === item.name);
                      const avgPaid = item.avgPurchasePrice ?? localItem?.basePrice ?? 0;
                      const estUnitDiff = localItem ? localItem.sellPrice - avgPaid : 0;
                      return (
                        <button
                          key={item.name}
                          onClick={() => handleSelectFromCargo(item)}
                          onDoubleClick={() => handleSellAllFromCargo(item)}
                          title="Click to select • Double-click to sell all"
                          className={`grid grid-cols-[1fr_auto_auto] gap-x-3 w-full text-left px-2 py-1.5 rounded text-xs transition ${
                            selectedCommodity?.name === item.name ? 'bg-cyan-500/25 border border-cyan-400/50' : 'hover:bg-slate-700/50'
                          }`}
                        >
                          <span className="text-cyan-200 truncate">{item.name}</span>
                          <span className="text-yellow-300 font-mono text-right">{item.quantity}</span>
                          <span
                            className={`font-mono text-right ${
                              !localItem
                                ? 'text-amber-400'
                                : estUnitDiff >= 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {!localItem
                              ? 'Untraded'
                              : estUnitDiff >= 0
                              ? `+${estUnitDiff * item.quantity}©`
                              : `${estUnitDiff * item.quantity}©`}
                          </span>
                        </button>
                      );
                    })
                  ) : (
                    <p className="text-gray-500 text-xs p-2">Cargo hold is empty.</p>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {activeTab === 'ROUTES' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-grow min-h-0 overflow-hidden">
            {/* Live Arbitrage Scanner */}
            <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700 flex flex-col min-h-0">
              <h3 className="font-orbitron text-sm text-emerald-300 border-b border-emerald-400/30 pb-1.5 mb-2">
                Live Arbitrage Scanner (Buy Here → Sell Nearby)
              </h3>
              <div className="flex-grow overflow-y-auto space-y-2 pr-1">
                {arbitrageDeals.length > 0 ? (
                  arbitrageDeals.map((deal, idx) => (
                    <div
                      key={`${deal.commodity}-${deal.sellSystemId}-${idx}`}
                      className="p-2.5 rounded bg-slate-900/70 border border-slate-700/80 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-cyan-200">{deal.commodity}</div>
                        <div className="text-slate-400">
                          Sell at <span className="text-white font-semibold">{deal.sellSystemName}</span> ({deal.distanceLY} LY)
                          {!deal.inJumpRange && <span className="text-rose-400 ml-1">[Refuel Needed]</span>}
                        </div>
                        <div className="text-[11px] font-mono text-slate-400">
                          Buy {deal.buyPrice}© → Sell {deal.sellPrice}© • Risk:{' '}
                          <span className={deal.risk === 'High' ? 'text-rose-400' : deal.risk === 'Medium' ? 'text-amber-300' : 'text-emerald-400'}>
                            {deal.risk}
                          </span>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono text-emerald-400 font-bold text-sm">+{deal.profitPerUnit}©/u</div>
                        <button
                          onClick={() => {
                            const found = marketData.find(m => m.name === deal.commodity);
                            if (found) {
                              setSelectedCommodity(found);
                              setActiveTab('COMMODITIES');
                            }
                          }}
                          className="mt-1 px-2 py-0.5 bg-cyan-700 hover:bg-cyan-600 text-white rounded text-[10px]"
                        >
                          Select Good
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-slate-500 p-2">No high-margin arbitrage routes detected from this system.</p>
                )}
              </div>
            </div>

            {/* Procedural Trade Corridors */}
            <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700 flex flex-col min-h-0">
              <h3 className="font-orbitron text-sm text-orange-300 border-b border-orange-300/30 pb-1.5 mb-2">
                Established Galactic Trade Corridors
              </h3>
              <div className="flex-grow overflow-y-auto space-y-2 pr-1">
                {tradeRoutes.length > 0 ? (
                  tradeRoutes.map(route => {
                    const destName = route.startSystemId === currentSystem.id ? route.endSystemName : route.startSystemName;
                    return (
                      <div key={route.id} className="p-2.5 rounded bg-slate-900/70 border border-slate-700/80 text-xs space-y-1">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-orange-200">{route.name}</span>
                          <span className="font-mono text-cyan-300">{route.distanceLY} LY</span>
                        </div>
                        <div className="flex justify-between text-slate-400">
                          <span>Destination: <strong className="text-white">{destName}</strong></span>
                          <span className="text-emerald-400 font-mono">~{route.estimatedProfitPerTonne}©/T ({route.profitRating})</span>
                        </div>
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <span>Type: {route.type}</span>
                          <span className={route.piracyRisk > 50 ? 'text-rose-400' : 'text-amber-300'}>Piracy Risk: {route.piracyRisk}%</span>
                        </div>
                        <div className="text-[11px] text-cyan-300/80">
                          Key Goods: {route.recommendedGoods.join(', ')}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-500 p-2">No major trade corridors pass directly through {currentSystem.name}.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'HISTORY_OPS' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-grow min-h-0 overflow-hidden">
            {/* Commander Financial Ledger */}
            <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700 flex flex-col min-h-0">
              <div className="flex items-center justify-between gap-2 border-b border-cyan-400/30 pb-1.5 mb-2">
                <h3 className="font-orbitron text-sm text-cyan-300">
                  Commander Financial Ledger ({filteredLedger.length})
                </h3>
              </div>
              <div className="flex flex-wrap gap-1 mb-2">
                {LEDGER_FILTERS.map(f => (
                  <button
                    key={f.id}
                    onClick={() => {
                      audioService.playUIClick();
                      setLedgerFilter(f.id);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono border transition ${
                      ledgerFilter === f.id
                        ? 'bg-cyan-500/25 text-cyan-200 border-cyan-400/60'
                        : 'bg-slate-900/70 text-slate-400 border-slate-700 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex-grow overflow-y-auto space-y-1.5 pr-1">
                {filteredLedger.length > 0 ? (
                  filteredLedger.map(entry => {
                    const meta = LEDGER_TYPE_META[entry.type] || LEDGER_TYPE_META.OPS;
                    const isCredit = entry.creditDelta > 0;
                    const isDebit = entry.creditDelta < 0;
                    const formattedDelta =
                      entry.creditDelta === 0
                        ? '0 ©'
                        : `${isCredit ? '+' : '-'}${Math.abs(entry.creditDelta).toLocaleString()} ©`;
                    const isMarketTrade = entry.type === 'BUY' || entry.type === 'SELL';
                    return (
                      <div
                        key={entry.id}
                        className="p-2 rounded bg-slate-900/60 border border-slate-700/60 text-xs flex justify-between items-center gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${meta.className}`}
                            >
                              {meta.label}
                            </span>
                            <span className="text-white font-medium truncate">
                              {isMarketTrade ? `${entry.quantity}x ${entry.commodity}` : entry.commodity}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {entry.systemName}
                            {entry.detail
                              ? ` • ${entry.detail}`
                              : isMarketTrade
                              ? ` @ ${entry.pricePerUnit.toLocaleString()} ©`
                              : ''}
                          </div>
                        </div>
                        <div className="text-right font-mono shrink-0">
                          <div
                            className={
                              isCredit
                                ? 'text-emerald-400 font-bold'
                                : isDebit
                                ? 'text-amber-300 font-bold'
                                : 'text-slate-300'
                            }
                          >
                            {formattedDelta}
                          </div>
                          {typeof entry.profit === 'number' && (
                            <div
                              className={
                                entry.profit >= 0
                                  ? 'text-emerald-400 text-[11px]'
                                  : 'text-rose-400 text-[11px]'
                              }
                            >
                              P&L: {entry.profit >= 0 ? '+' : ''}
                              {entry.profit.toLocaleString()}©
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-500 p-2">
                    {ledgerEntries.length === 0
                      ? 'No transactions recorded yet.'
                      : 'No transactions match this filter.'}
                  </p>
                )}
              </div>
            </div>

            {/* Market Manipulation Ops */}
            <div className="bg-slate-800/50 p-3 rounded-lg border border-slate-700 flex flex-col min-h-0">
              <h3 className="font-orbitron text-sm text-purple-300 border-b border-purple-400/30 pb-1.5 mb-2">
                Market Manipulation Terminal
              </h3>
              <p className="text-xs text-slate-300 mb-3">
                Target Commodity:{' '}
                <strong className="text-cyan-300">{selectedCommodity?.name || marketData[0]?.name || 'None'}</strong>
                <span className="text-slate-400"> (Select any commodity in the Market tab to switch target)</span>
              </p>

              <div className="grid grid-cols-1 gap-2 flex-grow overflow-y-auto pr-1">
                <button
                  onClick={() => handleManipulation('FOMENT_DEMAND')}
                  className="p-2.5 rounded bg-slate-900/80 hover:bg-purple-900/40 border border-purple-500/40 text-left transition"
                >
                  <div className="flex justify-between text-xs font-bold text-purple-200">
                    <span>Foment Demand (+24% Price)</span>
                    <span className="font-mono text-yellow-300">1,500 ©</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Spread supply-shortage rumors across station comms before selling your cargo.</p>
                </button>

                <button
                  onClick={() => handleManipulation('STOCKPILE')}
                  className="p-2.5 rounded bg-slate-900/80 hover:bg-purple-900/40 border border-purple-500/40 text-left transition"
                >
                  <div className="flex justify-between text-xs font-bold text-purple-200">
                    <span>Corner & Stockpile (+32% Price)</span>
                    <span className="font-mono text-yellow-300">2,500 ©</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Pay local brokers to lock warehouse inventory, driving station prices sharply higher.</p>
                </button>

                <button
                  onClick={() => handleManipulation('DUMP')}
                  className="p-2.5 rounded bg-slate-900/80 hover:bg-cyan-900/40 border border-cyan-500/40 text-left transition"
                >
                  <div className="flex justify-between text-xs font-bold text-cyan-200">
                    <span>Bear Raid / Dump (-24% Price)</span>
                    <span className="font-mono text-yellow-300">1,200 ©</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Trigger panic liquidation so you can buy bulk cargo at depressed prices.</p>
                </button>

                <button
                  onClick={() => handleManipulation('BOYCOTT')}
                  className="p-2.5 rounded bg-slate-900/80 hover:bg-cyan-900/40 border border-cyan-500/40 text-left transition"
                >
                  <div className="flex justify-between text-xs font-bold text-cyan-200">
                    <span>Merchant Boycott (-28% Price)</span>
                    <span className="font-mono text-yellow-300">1,800 ©</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">Coordinate buyers to stall station demand. High SEC scrutiny outside Anarchy systems.</p>
                </button>
              </div>

              {opsLog && (
                <div className="mt-2 p-2 rounded bg-black/50 border border-purple-400/40 text-xs text-purple-200">
                  {opsLog}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <aside className="space-y-3 flex flex-col min-h-0">
        <ShipStatusPanel ship={ship} />
        <div className="bg-slate-800/60 p-4 rounded-lg border border-slate-700 flex-grow flex flex-col min-h-0">
          <h3 className="font-orbitron text-md text-orange-300 border-b border-orange-300/30 pb-1.5 mb-2">
            Trade Terminal
          </h3>
          {selectedCommodity ? (
            <div className="flex-grow flex flex-col justify-between text-white">
              <div>
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="text-lg font-bold text-cyan-200">{selectedCommodity.name}</h4>
                    <p className="text-xs text-gray-400 mb-2">
                      {selectedCommodity.category} • {selectedCommodity.weight}T/unit
                    </p>
                  </div>
                  <MiniSparkline data={selectedCommodity.priceHistory} trend={selectedCommodity.trend} />
                </div>
                <div className="space-y-1 font-mono text-xs bg-black/30 p-2.5 rounded border border-slate-700/60">
                  <p className="flex justify-between">
                    <span>Galactic Avg:</span>
                    <span className="text-slate-300">{selectedCommodity.basePrice} ©</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Station Sells (Buy):</span>
                    <span className="text-red-300">{selectedCommodity.buyPrice} ©</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Station Buys (Sell):</span>
                    <span className="text-emerald-300">{selectedCommodity.sellPrice} ©</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Station Stock:</span>
                    <span className="text-yellow-300">{selectedCommodity.quantity} u</span>
                  </p>
                  <p className="flex justify-between">
                    <span>Your Cargo:</span>
                    <span className="text-cyan-300">{currentCargoMap.get(selectedCommodity.name)?.quantity || 0} u</span>
                  </p>
                </div>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-700">
                <label htmlFor="trade-quantity" className="block text-xs font-medium text-gray-300 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  id="trade-quantity"
                  min={0}
                  value={tradeQuantity}
                  onChange={e => setTradeQuantity(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="w-full bg-slate-900 border border-slate-600 rounded px-3 py-1.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <div className="flex gap-1 mt-1.5 text-xs">
                  {[1, 5, 10, 25].map(n => (
                    <button key={n} onClick={() => setTradeQuantity(n)} className="px-2 py-1 bg-slate-700 rounded hover:bg-slate-600 flex-1">
                      {n}
                    </button>
                  ))}
                </div>

                {error && <p className="text-red-400 text-xs mt-2">{error}</p>}
                {statusMessage && <p className="text-emerald-400 text-xs mt-2">{statusMessage}</p>}

                <div className="grid grid-cols-2 gap-2 mt-3">
                  <button
                    onClick={() => handleTrade('buy')}
                    disabled={maxTrade('buy') === 0 || tradeQuantity === 0}
                    className="w-full bg-green-600 hover:bg-green-500 text-white font-bold py-2 px-2 rounded transition text-xs disabled:bg-gray-600 disabled:cursor-not-allowed"
                  >
                    Buy ({(tradeQuantity * selectedCommodity.buyPrice).toLocaleString()}©)
                  </button>
                  <button
                    onClick={() => handleTrade('sell')}
                    disabled={maxTrade('sell') === 0 || tradeQuantity === 0}
                    className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-2 px-2 rounded transition text-xs disabled:bg-gray-600 disabled:cursor-not-allowed"
                  >
                    Sell ({(tradeQuantity * selectedCommodity.sellPrice).toLocaleString()}©)
                  </button>
                  <button
                    onClick={() => setTradeQuantity(maxTrade('buy'))}
                    className="py-1.5 bg-green-900/70 hover:bg-green-800 border border-green-500/40 rounded text-xs"
                  >
                    Max Buy ({maxTrade('buy')})
                  </button>
                  <button
                    onClick={() => setTradeQuantity(maxTrade('sell'))}
                    className="py-1.5 bg-red-900/70 hover:bg-red-800 border border-red-500/40 rounded text-xs"
                  >
                    Max Sell ({maxTrade('sell')})
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-grow flex flex-col items-center justify-center gap-2 px-2">
              {error && <p className="text-red-400 text-xs text-center">{error}</p>}
              <p className="text-gray-500 text-xs text-center">Select a commodity from the market or your cargo hold to trade.</p>
            </div>
          )}
        </div>
      </aside>
    </main>
  );
};

export default MarketplaceView;