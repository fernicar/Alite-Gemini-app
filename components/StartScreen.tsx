import React from 'react';

interface StartScreenProps {
  onNewGame: () => void;
  onContinue: () => void;
  hasSave: boolean;
}

export const StartScreen: React.FC<StartScreenProps> = ({ onNewGame, onContinue, hasSave }) => {
  return (
    <div
      className="relative flex flex-col items-center justify-center w-full h-screen overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse at 30% 25%, rgba(8, 145, 178, 0.25), transparent 55%), radial-gradient(ellipse at 75% 75%, rgba(124, 45, 18, 0.2), transparent 50%), linear-gradient(180deg, #020617 0%, #090d1f 55%, #020617 100%)',
      }}
    >
      <div className="relative z-10 flex flex-col items-center gap-8 p-12 bg-slate-950/70 backdrop-blur-md rounded-xl border border-cyan-500/35 shadow-[0_0_60px_rgba(8,145,178,0.28)] max-w-lg w-[92%]">
        <div className="text-center">
          <p className="text-xs font-mono tracking-[0.35em] text-orange-300/90 uppercase mb-2">
            Eight Galaxies • 2,048 Star Systems
          </p>
          <h1 className="text-7xl sm:text-8xl font-orbitron text-transparent bg-clip-text bg-gradient-to-b from-cyan-200 via-cyan-400 to-blue-600 tracking-widest drop-shadow-[0_0_16px_rgba(34,211,238,0.45)]">
            ALITE
          </h1>
          <p className="text-cyan-300/80 font-mono tracking-[0.2em] mt-3 text-xs sm:text-sm uppercase">
            Space Trading, Combat & Frontier Chronicles
          </p>
        </div>

        <div className="flex flex-col gap-3.5 w-64">
          {hasSave && (
            <button
              onClick={onContinue}
              className="w-full py-3.5 px-6 bg-cyan-600 hover:bg-cyan-500 text-white font-orbitron font-bold tracking-wider rounded border border-cyan-300/60 transition-all duration-200 hover:shadow-[0_0_20px_rgba(34,211,238,0.45)]"
            >
              CONTINUE VOYAGE
            </button>
          )}

          <button
            onClick={onNewGame}
            className={`w-full py-3.5 px-6 text-white font-orbitron font-bold tracking-wider rounded border transition-all duration-200 ${
              hasSave
                ? 'bg-slate-800 hover:bg-slate-700 border-slate-500/60'
                : 'bg-cyan-600 hover:bg-cyan-500 border-cyan-300/60 hover:shadow-[0_0_20px_rgba(34,211,238,0.45)]'
            }`}
          >
            NEW COMMANDER
          </button>
        </div>

        <div className="text-slate-400 font-mono text-[11px] text-center space-y-1">
          <p>2D Tactical Flight • Dynamic Markets • Factions • Storyline Campaign</p>
        </div>
      </div>
    </div>
  );
};
