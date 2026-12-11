import React, { useState, useEffect } from 'react';
import { Ship, StarSystem, Mission } from '../types';
import { missionService } from '../services/missionService';
import { ShipStatusPanel } from './ShipStatusPanel';
import { audioService } from '../services/audioService';

const DIFFICULTY_BADGE: Record<string, string> = {
  Easy: 'bg-emerald-950 text-emerald-300 border-emerald-500/40',
  Medium: 'bg-cyan-950 text-cyan-300 border-cyan-500/40',
  Hard: 'bg-amber-950 text-amber-300 border-amber-500/40',
  Extreme: 'bg-purple-950 text-purple-200 border-purple-400/60',
  Elite: 'bg-purple-950 text-purple-200 border-purple-400/60',
};

const MissionBoardView: React.FC<{
  currentSystem: StarSystem;
  ship: Ship;
  activeMission: Mission | null;
  onAcceptMission: (mission: Mission) => void;
  onReturnToStation: () => void;
}> = ({ currentSystem, ship, onReturnToStation }) => {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [selectedMission, setSelectedMission] = useState<Mission | null>(null);
  const [currentActiveMission, setCurrentActiveMission] = useState<Mission | null>(
    missionService.getActiveMission()
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  useEffect(() => {
    setMissions(missionService.getAvailableMissions(currentSystem));
    setSelectedMission(null);
    setConfirmAbandon(false);

    const unsubscribe = missionService.subscribe(() => {
      setCurrentActiveMission(missionService.getActiveMission());
      setMissions(missionService.getAvailableMissions(currentSystem));
    });

    return unsubscribe;
  }, [currentSystem]);

  const handleAccept = () => {
    if (!selectedMission) return;
    const res = missionService.acceptMission(selectedMission);
    if (res.success) {
      audioService.playBuySound();
      setSelectedMission(null);
    } else {
      audioService.playUIClick();
    }
    setFeedback({ ok: res.success, text: res.message });
  };

  const handleAbandon = () => {
    audioService.playSellSound();
    const result = missionService.abandonMission(currentSystem);
    setConfirmAbandon(false);
    setFeedback({ ok: result.success, text: result.message });
  };

  const handleRefresh = () => {
    audioService.playUIClick();
    setMissions(missionService.refreshMissions(currentSystem));
    setSelectedMission(null);
    setFeedback({ ok: true, text: 'Contract wire refreshed with latest local postings.' });
  };

  return (
    <main className="grid flex-grow grid-cols-1 gap-4 p-4 min-h-0 lg:grid-cols-[1fr_350px]">
      <section className="bg-black/60 rounded-lg border border-cyan-400/20 p-4 flex flex-col gap-4 min-h-0">
        <div className="flex flex-wrap justify-between items-center gap-2 border-b border-cyan-400/20 pb-3">
          <div>
            <h2 className="font-orbitron text-2xl text-cyan-300">
              Mission Board: {currentSystem.name}
            </h2>
            <p className="text-xs font-mono text-slate-400">
              GalCop Dispatch, Free Traders Charters & Frontier Chronicles Campaign
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleRefresh}
              className="bg-slate-700 hover:bg-slate-600 text-cyan-200 font-mono text-xs py-2 px-3 rounded border border-slate-500 transition"
            >
              Refresh Feed
            </button>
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

        <div className="grid grid-cols-1 md:grid-cols-[1fr_1.4fr] gap-4 flex-grow min-h-0 overflow-hidden">
          {/* Mission List */}
          <div className="bg-slate-900/60 p-4 rounded-lg border border-slate-700 flex flex-col min-h-0">
            <h3 className="font-orbitron text-sm uppercase tracking-wider text-orange-300 border-b border-orange-300/30 pb-2 mb-3">
              Available Contracts ({missions.length})
            </h3>
            <div className="flex-grow overflow-y-auto pr-1 space-y-2">
              {missions.length > 0 ? (
                missions.map(mission => {
                  const isStory = mission.type === 'Storyline';
                  const isSelected = selectedMission?.id === mission.id;
                  return (
                    <button
                      key={mission.id}
                      onClick={() => {
                        audioService.playUIClick();
                        setSelectedMission(mission);
                      }}
                      className={`w-full text-left p-3 rounded-md border transition duration-150 ${
                        isSelected
                          ? 'bg-cyan-500/20 border-cyan-400 ring-1 ring-cyan-400/50'
                          : isStory
                          ? 'bg-purple-950/40 border-purple-500/50 hover:bg-purple-900/40'
                          : 'bg-slate-800/50 border-slate-700/70 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-2">
                        <p
                          className={`font-bold text-sm leading-snug ${
                            isStory ? 'text-purple-200' : 'text-cyan-200'
                          }`}
                        >
                          {mission.title}
                        </p>
                        {mission.difficulty && (
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${
                              DIFFICULTY_BADGE[mission.difficulty] || DIFFICULTY_BADGE.Medium
                            }`}
                          >
                            {mission.difficulty}
                          </span>
                        )}
                      </div>
                      <div className="flex justify-between items-center mt-1.5 text-xs font-mono">
                        <span className="text-slate-400">
                          {mission.type}
                          {mission.destinationSystemName ? ` → ${mission.destinationSystemName}` : ''}
                        </span>
                        <span className="text-yellow-300 font-bold">
                          {mission.reward.toLocaleString()} ©
                        </span>
                      </div>
                    </button>
                  );
                })
              ) : (
                <p className="text-slate-500 text-sm">No contracts posted right now. Try Refresh Feed.</p>
              )}
            </div>
          </div>

          {/* Contract Briefing & Active Contract */}
          <div className="bg-slate-900/60 p-4 rounded-lg border border-slate-700 flex flex-col min-h-0 overflow-y-auto gap-4">
            <div className="flex-grow">
              <h3 className="font-orbitron text-sm uppercase tracking-wider text-orange-300 border-b border-orange-300/30 pb-2 mb-3">
                Contract Briefing
              </h3>
              {selectedMission ? (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-600 text-cyan-300">
                        {selectedMission.type}
                      </span>
                      {selectedMission.faction && (
                        <span className="text-xs font-mono text-slate-400">
                          Sponsor: {selectedMission.faction}
                        </span>
                      )}
                    </div>
                    <h4 className="text-xl font-orbitron text-white">{selectedMission.title}</h4>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed">{selectedMission.description}</p>

                  <div className="font-mono text-xs space-y-2 bg-black/40 p-3.5 rounded border border-slate-700/80">
                    <div className="flex justify-between">
                      <span className="text-slate-400">PAYOUT:</span>
                      <span className="text-emerald-400 font-bold">
                        {selectedMission.reward.toLocaleString()} ©
                      </span>
                    </div>
                    {selectedMission.reputationReward && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">REPUTATION:</span>
                        <span className="text-cyan-300">
                          +{selectedMission.reputationReward} ({selectedMission.faction || 'GalCop'})
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-slate-400">TARGET SYSTEM:</span>
                      <span className="text-purple-300">
                        {selectedMission.destinationSystemName || currentSystem.name}
                      </span>
                    </div>
                    {selectedMission.cargoRequired && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">CARGO ALLOCATION:</span>
                        <span className="text-blue-300">
                          {selectedMission.cargoRequired.quantity}t {selectedMission.cargoRequired.name}
                        </span>
                      </div>
                    )}
                    {selectedMission.targetName && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">BOUNTY TARGET:</span>
                        <span className="text-red-300">
                          {selectedMission.targetName} ({selectedMission.targetShipType})
                        </span>
                      </div>
                    )}
                    {selectedMission.requiredKills && (
                      <div className="flex justify-between">
                        <span className="text-slate-400">ELIMINATION QUOTA:</span>
                        <span className="text-amber-300">{selectedMission.requiredKills} Pirate Vessels</span>
                      </div>
                    )}
                  </div>

                  <button
                    onClick={handleAccept}
                    disabled={!!currentActiveMission}
                    className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-orbitron font-bold py-3 px-4 rounded transition duration-200 disabled:bg-slate-600 disabled:cursor-not-allowed"
                  >
                    {currentActiveMission ? 'Complete or Abandon Active Contract First' : 'Accept Contract'}
                  </button>
                </div>
              ) : (
                <p className="text-slate-500 text-sm py-8 text-center">
                  Select a contract on the left to inspect its dossier and objectives.
                </p>
              )}
            </div>

            {currentActiveMission && (
              <div className="bg-slate-950/80 p-4 rounded-lg border border-amber-500/40">
                <div className="flex justify-between items-center mb-1">
                  <span className="font-orbitron text-xs uppercase tracking-wider text-amber-400">
                    Active Contract
                  </span>
                  <span
                    className={`text-xs font-mono px-2 py-0.5 rounded ${
                      currentActiveMission.status === 'Completed'
                        ? 'bg-emerald-900/70 text-emerald-300'
                        : 'bg-blue-900/70 text-blue-300'
                    }`}
                  >
                    {currentActiveMission.status === 'Completed'
                      ? 'Ready to Claim (Dock)'
                      : 'In Progress'}
                  </span>
                </div>
                <p className="text-white font-bold text-sm">{currentActiveMission.title}</p>
                <p className="text-xs text-slate-400 mt-1">{currentActiveMission.description}</p>
                <div className="mt-2 flex flex-wrap gap-3 text-xs font-mono text-slate-300">
                  {currentActiveMission.requiredKills && (
                    <span>
                      Kills: {currentActiveMission.currentKills || 0}/{currentActiveMission.requiredKills}
                    </span>
                  )}
                  {currentActiveMission.destinationSystemName && (
                    <span>Dest: {currentActiveMission.destinationSystemName}</span>
                  )}
                  <span className="text-yellow-300">
                    Reward: {currentActiveMission.reward.toLocaleString()} ©
                  </span>
                </div>

                {!confirmAbandon ? (
                  <button
                    onClick={() => setConfirmAbandon(true)}
                    className="mt-3 text-xs font-mono text-red-400 hover:text-red-300 underline"
                  >
                    Abandon Contract (10% Breach Penalty)
                  </button>
                ) : (
                  <div className="mt-3 flex items-center gap-2 bg-red-950/50 border border-red-500/40 p-2 rounded">
                    <span className="text-xs font-mono text-red-200 flex-1">
                      Confirm breach? Fine: {Math.floor(currentActiveMission.reward * 0.1).toLocaleString()} ©
                    </span>
                    <button
                      onClick={handleAbandon}
                      className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white text-xs font-bold rounded"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => setConfirmAbandon(false)}
                      className="px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 text-xs rounded"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <aside className="space-y-4 flex flex-col">
        <ShipStatusPanel ship={ship} activeMission={currentActiveMission} />
      </aside>
    </main>
  );
};

export default MissionBoardView;
