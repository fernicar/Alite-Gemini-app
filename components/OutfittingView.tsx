import React, { useState, useMemo } from 'react';
import { Ship, StarSystem, ShipSlot, EquipmentItem } from '../types';
import { EQUIPMENT_LIST } from '../data/equipment';
import { ShipStatusPanel } from './ShipStatusPanel';
import { shipyardService } from '../services/shipyardService';
import { audioService } from '../services/audioService';

const OutfittingView: React.FC<{
  currentSystem: StarSystem;
  ship: Ship;
  onReturnToStation: () => void;
}> = ({ currentSystem, ship, onReturnToStation }) => {
  const [selectedSlot, setSelectedSlot] = useState<ShipSlot | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const availableEquipmentForSlot = useMemo(() => {
    if (!selectedSlot) return [];
    return EQUIPMENT_LIST.filter(
      item => item.compatibleSlotTypes.includes(selectedSlot.type) && item.class <= selectedSlot.size
    );
  }, [selectedSlot]);

  const handleEquipItem = (itemToEquip: EquipmentItem) => {
    if (!selectedSlot) return;

    const result = shipyardService.equipModule(selectedSlot, itemToEquip);
    if (result.success) {
      audioService.playBuySound();
      setFeedback({ ok: true, text: `Installed ${itemToEquip.name} (${itemToEquip.class}${itemToEquip.rating}).` });
      setSelectedSlot(null);
    } else {
      audioService.playUIClick();
      setFeedback({ ok: false, text: result.error || 'Failed to equip module.' });
    }
  };

  const handleSellItem = () => {
    if (!selectedSlot || !selectedSlot.equippedItem) return;
    const itemName = selectedSlot.equippedItem.name;
    const result = shipyardService.sellModule(selectedSlot);
    if (result.success) {
      audioService.playSellSound();
      setFeedback({ ok: true, text: `Sold ${itemName} for 90% salvage value.` });
      setSelectedSlot(null);
    } else {
      audioService.playUIClick();
      setFeedback({ ok: false, text: result.error || 'Failed to sell module.' });
    }
  };

  const groupedSlots = useMemo(() => {
    return ship.slots.reduce((acc, slot) => {
      if (!acc[slot.type]) {
        acc[slot.type] = [];
      }
      acc[slot.type].push(slot);
      return acc;
    }, {} as Record<string, ShipSlot[]>);
  }, [ship.slots]);

  return (
    <main className="grid flex-grow grid-cols-1 gap-4 p-4 min-h-0 lg:grid-cols-[1fr_350px]">
      <section className="bg-black/60 rounded-lg border border-cyan-400/20 p-4 flex flex-col gap-4 min-h-0">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="font-orbitron text-2xl text-cyan-300">Outfitting: {ship.name}</h2>
            <p className="text-xs font-mono text-slate-400">
              {currentSystem.stationName || `${currentSystem.name} Station`} • Tech Level {currentSystem.techLevel}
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
            <h3 className="font-orbitron text-lg text-orange-300 border-b border-orange-300/30 pb-2 mb-4">
              Ship Loadout
            </h3>
            <div className="flex-grow overflow-y-auto pr-2 space-y-4">
              {(Object.entries(groupedSlots) as [string, ShipSlot[]][]).map(([type, slots]) => (
                <div key={type}>
                  <h4 className="text-cyan-300 font-bold mb-2 text-sm uppercase tracking-wider">{type}</h4>
                  <div className="space-y-2">
                    {slots.map((slot, index) => (
                      <button
                        key={`${type}-${index}`}
                        onClick={() => {
                          audioService.playUIClick();
                          setSelectedSlot(slot);
                        }}
                        className={`w-full text-left p-2.5 rounded-md border transition duration-150 flex justify-between items-center ${
                          selectedSlot === slot
                            ? 'bg-cyan-500/20 border-cyan-400'
                            : 'bg-slate-900/60 border-slate-700/70 hover:bg-slate-700/50'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-mono text-gray-400">Class {slot.size} Bay</p>
                          <p className="text-white font-semibold">
                            {slot.equippedItem?.name || 'Empty Slot'}
                          </p>
                          {slot.equippedItem?.description && (
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              {slot.equippedItem.description}
                            </p>
                          )}
                        </div>
                        <span className="text-xs font-mono text-cyan-300 shrink-0 ml-2">
                          {slot.equippedItem ? `${slot.equippedItem.class}${slot.equippedItem.rating}` : '-'}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700 flex flex-col min-h-0">
            <h3 className="font-orbitron text-lg text-orange-300 border-b border-orange-300/30 pb-2 mb-4">
              Module Store
            </h3>
            {selectedSlot ? (
              <div className="flex-grow flex flex-col min-h-0">
                <h4 className="text-cyan-200 text-xs font-mono mb-2">
                  Fitting: {selectedSlot.type} (Max Class {selectedSlot.size})
                </h4>
                {selectedSlot.equippedItem && (
                  <div className="mb-3 p-2.5 bg-black/30 rounded border border-slate-600/70">
                    <div className="flex justify-between items-center">
                      <p className="font-bold text-white text-sm">{selectedSlot.equippedItem.name}</p>
                      <span className="text-xs font-mono text-slate-400">
                        Refund: {Math.round(selectedSlot.equippedItem.price * 0.9).toLocaleString()} ©
                      </span>
                    </div>
                    <button
                      onClick={handleSellItem}
                      className="w-full mt-2 bg-red-600 hover:bg-red-500 text-white font-bold py-1.5 px-2 rounded text-xs"
                    >
                      Uninstall & Sell
                    </button>
                  </div>
                )}
                <h5 className="text-orange-300 text-xs font-orbitron uppercase tracking-wider mb-2">
                  Compatible Modules
                </h5>
                <div className="flex-grow overflow-y-auto pr-1 space-y-2">
                  {availableEquipmentForSlot.map(item => {
                    const tradeIn = selectedSlot.equippedItem
                      ? Math.round(selectedSlot.equippedItem.price * 0.9)
                      : 0;
                    const netCost = item.price - tradeIn;
                    const alreadyInstalled = selectedSlot.equippedItem?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className="p-2.5 rounded bg-slate-900/70 border border-slate-700/80"
                      >
                        <div className="flex justify-between items-center">
                          <p className="text-white text-sm font-semibold">
                            {item.name}{' '}
                            <span className="text-xs font-mono text-cyan-300">
                              {item.class}
                              {item.rating}
                            </span>
                          </p>
                          <p className="text-xs font-mono text-yellow-300">
                            {item.price.toLocaleString()} ©
                          </p>
                        </div>
                        {item.description && (
                          <p className="text-[11px] text-slate-400 mt-1">{item.description}</p>
                        )}
                        <button
                          disabled={alreadyInstalled || ship.credits < netCost}
                          onClick={() => handleEquipItem(item)}
                          className="w-full mt-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-600 disabled:cursor-not-allowed text-white font-bold py-1.5 px-2 rounded text-xs"
                        >
                          {alreadyInstalled
                            ? 'Installed'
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
                <p className="text-gray-500 text-center text-sm">
                  Select a ship slot on the left to inspect or install upgrades (Lasers, Fuel Scoops, Docking Computers, Galactic Hyperdrive).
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