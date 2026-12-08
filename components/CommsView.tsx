import React, { useState, useEffect, useRef } from 'react';
import { Ship, StarSystem } from '../types';
import { ShipStatusPanel } from './ShipStatusPanel';
import { conversationSystem, StationContact } from '../src/game/ai/ConversationSystem';
import { audioService } from '../services/audioService';

interface CommsViewProps {
  currentSystem: StarSystem;
  ship: Ship;
  onReturnToStation: () => void;
}

const ACCENT_MAP: Record<string, string> = {
  emerald: 'border-emerald-400/50 bg-emerald-950/40 text-emerald-300',
  cyan: 'border-cyan-400/50 bg-cyan-950/40 text-cyan-300',
  amber: 'border-amber-400/50 bg-amber-950/40 text-amber-300',
  purple: 'border-purple-400/50 bg-purple-950/40 text-purple-300',
};

const TAG_STYLE: Record<string, string> = {
  TRADE: 'bg-emerald-900/70 text-emerald-300 border-emerald-500/40',
  INFO: 'bg-cyan-900/70 text-cyan-300 border-cyan-500/40',
  REP: 'bg-blue-900/70 text-blue-300 border-blue-500/40',
  LORE: 'bg-purple-900/70 text-purple-300 border-purple-500/40',
  RISK: 'bg-amber-900/70 text-amber-300 border-amber-500/40',
};

const CommsView: React.FC<CommsViewProps> = ({ currentSystem, ship, onReturnToStation }) => {
  const [contacts, setContacts] = useState<StationContact[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [outcomeNote, setOutcomeNote] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const list = conversationSystem.getStationContacts(currentSystem);
    setContacts(list);
    setSelectedId(list[0]?.id || '');
    setOutcomeNote(null);
  }, [currentSystem]);

  const activeContact = contacts.find(c => c.id === selectedId) || contacts[0];

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeContact?.messages.length, selectedId]);

  const handleChooseOption = (optionId: string) => {
    if (!activeContact) return;
    audioService.playUIClick();
    const res = conversationSystem.selectOption(currentSystem, activeContact.id, optionId);
    if (res.outcomeNote) {
      setOutcomeNote(res.outcomeNote);
    }
    setTick(t => t + 1);
  };

  const options = activeContact ? conversationSystem.getOptionsForContact(activeContact, ship) : [];

  return (
    <main className="grid flex-grow grid-cols-1 gap-4 p-4 min-h-0 lg:grid-cols-[1fr_350px]">
      <section className="bg-black/60 rounded-lg border border-cyan-400/20 p-4 flex flex-col gap-4 min-h-0">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-cyan-400/20 pb-3">
          <div>
            <h2 className="font-orbitron text-2xl text-cyan-300">Station Lounge & Subspace Comms</h2>
            <p className="text-xs text-slate-400 font-mono">
              {currentSystem.stationName || `${currentSystem.name} Station`} — Encrypted Local Channels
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

        {outcomeNote && (
          <div className="bg-emerald-950/60 border border-emerald-400/40 text-emerald-200 text-xs font-mono px-3 py-2 rounded flex justify-between items-center">
            <span>CHANNEL UPDATE: {outcomeNote}</span>
            <button onClick={() => setOutcomeNote(null)} className="text-emerald-400 hover:text-white ml-4">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-4 flex-grow min-h-0 overflow-hidden">
          {/* Contact Roster */}
          <div className="bg-slate-900/60 border border-slate-700/80 rounded-lg p-3 flex flex-col gap-2 overflow-y-auto">
            <h3 className="font-orbitron text-xs uppercase tracking-wider text-orange-300 mb-1">
              Station Contacts
            </h3>
            {contacts.map(contact => {
              const isSelected = contact.id === activeContact?.id;
              return (
                <button
                  key={contact.id}
                  onClick={() => {
                    audioService.playUIClick();
                    setSelectedId(contact.id);
                    setOutcomeNote(null);
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition duration-150 ${
                    isSelected
                      ? 'bg-cyan-950/60 border-cyan-400 ring-1 ring-cyan-400/40'
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded flex items-center justify-center font-orbitron font-bold text-sm border ${
                        ACCENT_MAP[contact.accentColor] || ACCENT_MAP.cyan
                      }`}
                    >
                      {contact.avatarCode}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-white truncate">{contact.name}</p>
                      <p className="text-xs text-slate-400 truncate">{contact.role}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-400">{contact.attitude}</span>
                    <span className="text-cyan-300">Trust {contact.trust}%</span>
                  </div>
                  <div className="w-full h-1 bg-slate-700 rounded overflow-hidden mt-1">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-300"
                      style={{ width: `${contact.trust}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {/* Dialogue Terminal */}
          {activeContact && (
            <div className="bg-slate-900/60 border border-slate-700/80 rounded-lg p-4 flex flex-col min-h-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-700/80 mb-3">
                <div>
                  <h3 className="font-orbitron text-lg text-cyan-200">{activeContact.name}</h3>
                  <p className="text-xs font-mono text-slate-400">
                    {activeContact.role} • {activeContact.faction}
                  </p>
                </div>
                <div className="text-right font-mono text-xs">
                  <span className="px-2 py-1 rounded bg-slate-800 border border-slate-600 text-cyan-300">
                    Attitude: {activeContact.attitude} ({activeContact.trust}%)
                  </span>
                </div>
              </div>

              {/* Message Transcript */}
              <div className="flex-grow overflow-y-auto space-y-3 pr-2 mb-4">
                {activeContact.messages.map(msg => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.isPlayer ? 'items-end' : 'items-start'}`}
                  >
                    <span className="text-[10px] font-mono text-slate-500 mb-0.5 px-1">
                      {msg.speaker}
                    </span>
                    <div
                      className={`max-w-[85%] rounded-lg px-3.5 py-2.5 text-sm leading-relaxed border ${
                        msg.isPlayer
                          ? 'bg-cyan-900/40 border-cyan-500/40 text-cyan-100'
                          : msg.tone === 'tip'
                          ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-100'
                          : msg.tone === 'suspicious'
                          ? 'bg-amber-950/50 border-amber-500/40 text-amber-100'
                          : 'bg-slate-800/80 border-slate-600/60 text-slate-200'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                ))}
                <div ref={logEndRef} />
              </div>

              {/* Dialogue Choices */}
              <div className="border-t border-slate-700/80 pt-3 space-y-2">
                <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Select Transmission:
                </p>
                {options.map(opt => (
                  <button
                    key={opt.id}
                    disabled={opt.disabled}
                    onClick={() => handleChooseOption(opt.id)}
                    className="w-full text-left px-3 py-2.5 rounded border border-slate-600/80 bg-slate-800/70 hover:bg-cyan-950/60 hover:border-cyan-400/60 disabled:opacity-45 disabled:cursor-not-allowed transition duration-150 flex items-center justify-between gap-3"
                  >
                    <span className="text-sm text-slate-100">{opt.label}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {opt.disabled && opt.disabledReason && (
                        <span className="text-[11px] font-mono text-slate-400">
                          ({opt.disabledReason})
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                          TAG_STYLE[opt.tag] || TAG_STYLE.INFO
                        }`}
                      >
                        {opt.tag}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <aside className="space-y-4 flex flex-col">
        <ShipStatusPanel ship={ship} />
      </aside>
    </main>
  );
};

export default CommsView;
