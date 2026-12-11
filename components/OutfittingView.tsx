import React, { useState, useMemo } from 'react';
import { Ship, StarSystem, ShipSlot, EquipmentItem, ShipSlotType } from '../types';
import { EQUIPMENT_LIST } from '../data/equipment';
import { ShipStatusPanel } from './ShipStatusPanel';
import { shipyardService } from '../services/shipyardService';
import { stationService } from '../services/stationService';
import { audioService } from '../services/audioService';

const SLOT_ORDER: ShipSlotType[] = [
  'Hardpoint',
  'MissilePylon',
  'UtilityMount',
  'CoreInternal',
  'OptionalInternal',
];

const SLOT_LABELS: Record<ShipSlotType, string> = {
  Hardpoint: 'Weapon Hardpoints',
  MissilePylon: 'Missile Pylons (Ordnance)',
  UtilityMount: 'Utility Mounts',
  CoreInternal: 'Core Internals',
  OptionalInternal: 'Optional Internals',
};

const OutfittingView: React.FC<{
  currentSystem: StarSystem;
  ship: Ship;
  onReturnToStation: () => void;
}> = ({ currentSystem, ship, onReturnToStation }) => {
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const selectedSlot: ShipSlot | null =
    selectedSlotIndex !== null ? ship.slots[selectedSlotIndex] ?? null : null;

  const quotes = stationService.getQuotes(ship, currentSystem);

  const availableEquipmentForSlot = useMemo(() => {
    if (!selectedSlot) return [];
    return EQUIPMENT_LIST.filter(
      item =>
        item.compatibleSlotTypes.includes(selectedSlot.type) &&
        item.class <= selectedSlot.size
    ).sort((a, b) => (a.minTechLevel ?? 1) - (b.minTechLevel ?? 1) || a.price - b.price);
  }, [selectedSlot]);

  const handleEquipItem = (itemToEquip: EquipmentItem) => {
    if (!selectedSlot) return;

    const result = shipyardService.equipModule(
      selectedSlot,
      itemToEquip,
      currentSystem.techLevel,
      currentSystem
    );
    if (result.success) {
      audioService.playBuySound();
      setFeedback({
        ok: true,
        text: `Installed ${itemToEquip.name} (${itemToEquip.class}${itemToEquip.rating}).`,
      });
    } else {
      audioService.playUIClick();
      setFeedback({ ok: false, text: result.error || 'Failed to equip module.' });
    }
  };

  const handleSellItem = () => {
    if (!selectedSlot || !selectedSlot.equippedItem) return;
    const itemName = selectedSlot.equippedItem.name;
    const result = shipyardService.sellModule(selectedSlot, currentSystem);
    if (result.success) {
      audioService.playSellSound();
      setFeedback({
        ok: true,
        text: `Sold ${itemName} for ${(result.refund ?? 0).toLocaleString()} © (90% salvage value).`,
      });
    } else {
      audioService.playUIClick();
      setFeedback({ ok: false, text: result.error || 'Failed to sell module.' });
    }
  };

  const handleQuickRefuel = () => {
    const res = stationService.refuelFull(currentSystem);
    if (res.success) audioService.playBuySound();
    else audioService.playUIClick();
    setFeedback({ ok: res.success, text: res.message });
  };

  const handleQuickBuyMissile = () => {
    const res = stationService.rearmMissiles(currentSystem, 1);
    if (res.success) audioService.playBuySound();
    else audioService.playUIClick();
    setFeedback({ ok: res.success, text: res.message });
  };

  const handleQuickSellMissile = () => {
    const res = stationService.sellMissiles(currentSystem, 1);
    if (res.success) audioService.playSellSound();
    else audioService.playUIClick();
    setFeedback({ ok: res.success, text: res.message });
  };

  const groupedSlots = useMemo(() => {
    const groups: { type: ShipSlotType; entries: { slot: ShipSlot; globalIndex: number }[] }[] = [];
    for (const type of SLOT_ORDER) {
      const entries: { slot: ShipSlot; globalIndex: number }[] = [];
      ship.slots.forEach((slot, globalIndex) => {
        if (slot.type === type) {
          entries.push({ slot, globalIndex });
        }
      });
      if (entries.length > 0) {
        groups.push({ type, entries });
      }
    }
    return groups;
  }, [ship.slots]);

  return (
    <main className="grid flex-grow grid-cols-1 gap-4 p-4 min-h-0 lg:grid-cols-[1fr_350px]">
      <section className="bg-black/60 rounded-lg border border-cyan-400/20 p-4 flex flex-col gap-3 min-h-0">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h2 className="font-orbitron text-2xl text-cyan-300">
              Ship Outfitting: {ship.name}
            </h2>
            <p className="text-xs font-mono text-slate-400">
              {currentSystem.stationName || `${currentSystem.name} Station`} • Tech Level{' '}
              <span className="text-cyan-300 font-bold">{currentSystem.techLevel}</span> • Higher-TL
              systems unlock advanced Alite gear
            </p>
          </div>
          <button
            onClick={() => {
              audioService.playUIClick();
              onReturnToStation();
            }}
            className="bg-orange-600 hover:bg-orange-500 text-white font-bold py-2 px-4 rounded transition duration-200"
          >
            Return to Concourse
          </button>
        </div>

        {/* Classic Alite Quick Supplies Strip: Fuel & Missile Pylons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-900/70 border border-slate-700/80 rounded-lg p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-orbitron text-xs text-cyan-300">HYPERSPACE FUEL</p>
              <p className="text-xs font-mono text-slate-300">
                {ship.fuel.toFixed(1)} / {ship.maxFuel.toFixed(1)} LY • {quotes.fuelUnitPrice} ©/LY
              </p>
            </div>
            <button
              disabled={quotes.fuelNeeded <= 0.01}
              onClick={handleQuickRefuel}
              className="px-3 py-1.5 rounded text-xs font-bold bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed text-white transition"
            >
              {quotes.fuelNeeded > 0.01 ? `Refuel (${quotes.fuelCost.toLocaleString()} ©)` : 'Tank Full'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 sm:border-l sm:border-slate-700/70 sm:pl-3">
            <div>
              <p className="font-orbitron text-xs text-orange-300">MISSILE RACK</p>
              <p className="text-xs font-mono text-slate-300">
                {ship.missiles} / {ship.maxMissiles} Pylons Armed • Buy {quotes.missileUnitPrice} © / Sell{' '}
                {quotes.missileSellPrice} ©
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                disabled={ship.missiles <= 0}
                onClick={handleQuickSellMissile}
                className="px-2.5 py-1.5 rounded text-xs font-bold bg-red-600/90 hover:bg-red-500 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed text-white transition"
              >
                Sell 1
              </button>
              <button
                disabled={quotes.missilesNeeded <= 0 || ship.credits < quotes.missileUnitPrice}
                onClick={handleQuickBuyMissile}
                className="px-2.5 py-1.5 rounded text-xs font-bold bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed text-white transition"
              >
                Buy 1
              </button>
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`px-3.5 py-2 rounded border text-xs font-mono flex justify-between items-center ${
              feedback.ok
                ? 'bg-emerald-950/60 border-emerald-400/40 text-emerald-200'
                : 'bg-red-950/60 border-red-400/40 text-red-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button onClick={() => setFeedback(null)} className="ml-3 opacity-75 hover:opacity-100">
              ✕
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr] gap-4 flex-grow min-h-0 overflow-hidden">
          <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700 flex flex-col min-h-0">
            <h3 className="font-orbitron text-lg text-orange-300 border-b border-orange-300/30 pb-2 mb-3">
              Ship Loadout
            </h3>
            <div className="flex-grow overflow-y-auto pr-2 space-y-4">
              {groupedSlots.map(({ type, entries }) => (
                <div key={type}>
                  <h4 className="text-cyan-300 font-bold mb-2 text-xs font-orbitron uppercase tracking-wider">
                    {SLOT_LABELS[type]}
                  </h4>
                  <div className="space-y-2">
                    {entries.map(({ slot, globalIndex }, localIdx) => {
                      const isSelected = selectedSlotIndex === globalIndex;
                      const item = slot.equippedItem;
                      return (
                        <button
                          key={`${type}-${globalIndex}`}
                          onClick={() => {
                            audioService.playUIClick();
                            setSelectedSlotIndex(globalIndex);
                          }}
                          className={`w-full text-left p-2.5 rounded-md border transition duration-150 flex justify-between items-center ${
                            isSelected
                              ? 'bg-cyan-500/20 border-cyan-400'
                              : 'bg-slate-900/60 border-slate-700/70 hover:bg-slate-700/50'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-xs font-mono text-gray-400">
                                {type === 'MissilePylon'
                                  ? `Pylon #${localIdx + 1}`
                                  : `Class ${slot.size} Bay`}
                              </p>
                              {item?.consumable && (
                                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-amber-950/70 border border-amber-500/40 text-amber-300">
                                  {slot.chargesRemaining !== undefined
                                    ? `${slot.chargesRemaining} BURSTS`
                                    : type === 'MissilePylon'
                                    ? 'ORDNANCE'
                                    : 'ONE-SHOT'}
                                </span>
                              )}
                            </div>
                            <p className="text-white font-semibold">
                              {item?.name || (type === 'MissilePylon' ? 'Empty Pylon' : 'Empty Slot')}
                            </p>
                            {item?.description && (
                              <p className="text-[11px] text-slate-400 mt-0.5">{item.description}</p>
                            )}
                          </div>
                          <span className="text-xs font-mono text-cyan-300 shrink-0 ml-2">
                            {item ? `${item.class}${item.rating}` : '-'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700 flex flex-col min-h-0">
            <h3 className="font-orbitron text-lg text-orange-300 border-b border-orange-300/30 pb-2 mb-3">
              Equipment Store
            </h3>
            {selectedSlot ? (
              <div className="flex-grow flex flex-col min-h-0">
                <h4 className="text-cyan-200 text-xs font-mono mb-2">
                  Fitting: {SLOT_LABELS[selectedSlot.type]} (Max Class {selectedSlot.size})
                </h4>
                {selectedSlot.equippedItem && (
                  <div className="mb-3 p-2.5 bg-black/30 rounded border border-slate-600/70">
                    <div className="flex justify-between items-center">
                      <p className="font-bold text-white text-sm">
                        {selectedSlot.equippedItem.name}
                      </p>
                      <span className="text-xs font-mono text-emerald-300">
                        Sell: +{Math.round(selectedSlot.equippedItem.price * 0.9).toLocaleString()} ©
                      </span>
                    </div>
                    {selectedSlot.chargesRemaining !== undefined && (
                      <p className="text-[11px] font-mono text-amber-300 mt-0.5">
                        Charges remaining: {selectedSlot.chargesRemaining}
                      </p>
                    )}
                    <button
                      onClick={handleSellItem}
                      className="w-full mt-2 bg-red-600 hover:bg-red-500 text-white font-bold py-1.5 px-2 rounded text-xs transition"
                    >
                      Uninstall &amp; Sell
                    </button>
                  </div>
                )}
                <h5 className="text-orange-300 text-xs font-orbitron uppercase tracking-wider mb-2">
                  Compatible Equipment
                </h5>
                <div className="flex-grow overflow-y-auto pr-1 space-y-2">
                  {availableEquipmentForSlot.map(item => {
                    const tradeIn = selectedSlot.equippedItem
                      ? Math.round(selectedSlot.equippedItem.price * 0.9)
                      : 0;
                    const netCost = item.price - tradeIn;
                    const alreadyInstalled = selectedSlot.equippedItem?.id === item.id;
                    const reqTL = item.minTechLevel ?? 1;
                    const techLocked = currentSystem.techLevel < reqTL;
                    const conflictItem = ship.slots.find(
                      s =>
                        s !== selectedSlot &&
                        s.equippedItem &&
                        (item.incompatibleWith?.includes(s.equippedItem.id) ||
                          s.equippedItem.incompatibleWith?.includes(item.id))
                    )?.equippedItem;

                    return (
                      <div
                        key={item.id}
                        className={`p-2.5 rounded border ${
                          techLocked
                            ? 'bg-slate-950/60 border-slate-800 opacity-65'
                            : 'bg-slate-900/70 border-slate-700/80'
                        }`}
                      >
                        <div className="flex justify-between items-center gap-2">
                          <p className="text-white text-sm font-semibold">
                            {item.name}{' '}
                            <span className="text-xs font-mono text-cyan-300">
                              {item.class}
                              {item.rating}
                            </span>
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                techLocked
                                  ? 'bg-red-950/70 border-red-500/40 text-red-300'
                                  : 'bg-slate-800 border-slate-600 text-slate-300'
                              }`}
                            >
                              TL {reqTL}+
                            </span>
                            <p className="text-xs font-mono text-yellow-300">
                              {item.price.toLocaleString()} ©
                            </p>
                          </div>
                        </div>
                        {item.description && (
                          <p className="text-[11px] text-slate-400 mt-1">{item.description}</p>
                        )}
                        {conflictItem && (
                          <p className="text-[10px] font-mono text-amber-300 mt-1">
                            Incompatible with installed {conflictItem.name}
                          </p>
                        )}
                        <button
                          disabled={
                            alreadyInstalled ||
                            techLocked ||
                            Boolean(conflictItem) ||
                            ship.credits < netCost
                          }
                          onClick={() => handleEquipItem(item)}
                          className="w-full mt-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-bold py-1.5 px-2 rounded text-xs transition"
                        >
                          {alreadyInstalled
                            ? 'Installed'
                            : techLocked
                            ? `Requires Tech Level ${reqTL}+`
                            : conflictItem
                            ? `Uninstall ${conflictItem.name} First`
                            : netCost <= 0
                            ? `Install (Refund +${Math.abs(netCost).toLocaleString()} ©)`
                            : `Buy & Equip (${netCost.toLocaleString()} ©)`}
                        </button>
                      </div>
                    );
                  })}
                  {availableEquipmentForSlot.length === 0 && (
                    <p className="text-sm text-gray-500">No compatible items available.</p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-grow flex items-center justify-center">
                <p className="text-gray-500 text-center text-sm px-2">
                  Select any slot on the left — including individual Missile Pylons, Hardpoints,
                  Utility Mounts, or Internal Bays — to buy, upgrade, or uninstall &amp; sell
                  equipment.
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      <aside className="space-y-4 flex flex-col">
        <ShipStatusPanel ship={ship} />
      </aside>
    </main>
  );
};

export default OutfittingView;