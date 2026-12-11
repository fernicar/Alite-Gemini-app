/**
 * Conversation System - Interactive Station Lounge & Subspace Comms Dialogue Engine
 * Ported from read-only-backup/src/game/ai/ConversationSystem.txt
 */

import { StarSystem, Ship } from '../../../types';
import { NameGenerator } from '../procedural/NameGenerator';
import { planetStationGenerator } from '../procedural/PlanetStationGenerator';
import { marketService } from '../../../services/marketService';
import { commanderService } from '../../../services/commanderService';
import { playerShipService } from '../../../services/playerShipService';
import { ledgerService } from '../../../services/ledgerService';

export type ContactRole = 'Station Trader' | 'GalCop Officer' | 'Underworld Broker' | 'Frontier Scout';

export interface DialogueMessage {
  id: string;
  speaker: string;
  isPlayer: boolean;
  text: string;
  tone: 'neutral' | 'friendly' | 'formal' | 'suspicious' | 'tip';
  timestamp: number;
}

export interface DialogueOption {
  id: string;
  label: string;
  tag: 'INFO' | 'TRADE' | 'REP' | 'LORE' | 'RISK';
  costCredits?: number;
  disabled?: boolean;
  disabledReason?: string;
}

export interface StationContact {
  id: string;
  name: string;
  role: ContactRole;
  faction: string;
  avatarCode: string;
  accentColor: string;
  trust: number; // 0-100
  attitude: 'Suspicious' | 'Neutral' | 'Cordial' | 'Trusted';
  introLine: string;
  messages: DialogueMessage[];
  askedTopics: string[];
}

function deriveAttitude(trust: number): StationContact['attitude'] {
  if (trust >= 75) return 'Trusted';
  if (trust >= 50) return 'Cordial';
  if (trust >= 25) return 'Neutral';
  return 'Suspicious';
}

class ConversationSystem {
  private contactCache = new Map<string, StationContact[]>();

  public getStationContacts(system: StarSystem): StationContact[] {
    const key = `${system.galaxyIndex ?? 0}:${system.id}`;
    const cached = this.contactCache.get(key);
    if (cached) return cached;

    const nameGen = new NameGenerator(`comms_${key}`);
    const profile = planetStationGenerator.getSystemProfile(system);
    const commander = commanderService.getCommander();

    const traderRep = commander.factionReputation['Free Traders Guild'] ?? 0;
    const galCopRep = commander.factionReputation['GalCop Federal Authority'] ?? 0;
    const syndicateRep = commander.factionReputation['Frontier Syndicate'] ?? 0;

    const traderName = `Merchant ${nameGen.generateCommanderName(`${key}_trader`)}`;
    const officerName = `Inspector ${nameGen.generateCommanderName(`${key}_officer`)}`;
    const brokerName = `Broker ${nameGen.generateCommanderName(`${key}_broker`)}`;
    const scoutName = `Pathfinder ${nameGen.generateCommanderName(`${key}_scout`)}`;

    const contacts: StationContact[] = [
      {
        id: `trader_${key}`,
        name: traderName,
        role: 'Station Trader',
        faction: 'Free Traders Guild',
        avatarCode: 'TR',
        accentColor: 'emerald',
        trust: Math.max(15, Math.min(90, 48 + Math.round(traderRep / 3))),
        attitude: deriveAttitude(48 + Math.round(traderRep / 3)),
        introLine: `Welcome aboard ${profile.primaryStation.name}, Commander. Freight margins are moving fast in ${system.name} today.`,
        messages: [],
        askedTopics: [],
      },
      {
        id: `officer_${key}`,
        name: officerName,
        role: 'GalCop Officer',
        faction: 'GalCop Federal Authority',
        avatarCode: 'GC',
        accentColor: 'cyan',
        trust: Math.max(10, Math.min(90, 45 + Math.round(galCopRep / 3) - (commander.bountyOwed > 0 ? 25 : 0))),
        attitude: deriveAttitude(45 + Math.round(galCopRep / 3) - (commander.bountyOwed > 0 ? 25 : 0)),
        introLine:
          commander.bountyOwed > 0
            ? `Hold it, pilot. GalCop records flag an active ${commander.bountyOwed.toLocaleString()} © bounty on your hull. Keep your hands off the weapons bus.`
            : `GalCop Security Desk, ${profile.primaryStation.name}. Security index stands at ${profile.primaryStation.securityLevel}%. Stay sharp out there.`,
        messages: [],
        askedTopics: [],
      },
      {
        id: `broker_${key}`,
        name: brokerName,
        role: 'Underworld Broker',
        faction: 'Frontier Syndicate',
        avatarCode: 'SY',
        accentColor: 'amber',
        trust: Math.max(15, Math.min(90, 35 + Math.round(syndicateRep / 3))),
        attitude: deriveAttitude(35 + Math.round(syndicateRep / 3)),
        introLine: `Keep your voice down near the airlock. If you have credits—or cargo customs shouldn't scan—we can talk business.`,
        messages: [],
        askedTopics: [],
      },
      {
        id: `scout_${key}`,
        name: scoutName,
        role: 'Frontier Scout',
        faction: 'Corporate Consortium',
        avatarCode: 'SC',
        accentColor: 'purple',
        trust: 55,
        attitude: 'Cordial',
        introLine: `Long-range astrogation logs updated for ${system.name}. ${profile.planets.length} charted bodies orbiting a ${profile.starType}.`,
        messages: [],
        askedTopics: [],
      },
    ];

    for (const c of contacts) {
      c.messages.push({
        id: `init_${c.id}`,
        speaker: c.name,
        isPlayer: false,
        text: c.introLine,
        tone: c.role === 'GalCop Officer' && commander.bountyOwed > 0 ? 'suspicious' : 'neutral',
        timestamp: Date.now(),
      });
    }

    this.contactCache.set(key, contacts);
    return contacts;
  }

  public getOptionsForContact(contact: StationContact, ship: Ship): DialogueOption[] {
    const asked = new Set(contact.askedTopics);

    switch (contact.role) {
      case 'Station Trader':
        return [
          {
            id: 'trade_tip',
            label: 'Ask for profitable trade routes out of this system',
            tag: 'TRADE',
          },
          {
            id: 'market_rumor',
            label: 'Ask about local supply shocks or shortages',
            tag: 'INFO',
          },
          {
            id: 'buy_drink',
            label: 'Buy a round of Lavian Brandy (150 ©, +Guild Rep)',
            tag: 'REP',
            costCredits: 150,
            disabled: asked.has('buy_drink') || ship.credits < 150,
            disabledReason: asked.has('buy_drink') ? 'Already shared a drink' : 'Need 150 ©',
          },
        ];
      case 'GalCop Officer':
        return [
          {
            id: 'security_brief',
            label: 'Request local space-lane security briefing',
            tag: 'INFO',
          },
          {
            id: 'report_pirates',
            label: 'File telemetry logs on pirate sightings (+GalCop Rep)',
            tag: 'REP',
            disabled: asked.has('report_pirates'),
            disabledReason: 'Telemetry already filed here',
          },
          {
            id: 'legal_advice',
            label: 'Inquire about bounties and combat ratings',
            tag: 'LORE',
          },
        ];
      case 'Underworld Broker':
        return [
          {
            id: 'black_market_intel',
            label: 'Ask where contraband fetches top credits',
            tag: 'TRADE',
          },
          {
            id: 'bribe_intel',
            label: 'Slip 300 © for syndicate market & smuggling intel',
            tag: 'RISK',
            costCredits: 300,
            disabled: asked.has('bribe_intel') || ship.credits < 300,
            disabledReason: asked.has('bribe_intel') ? 'Intel already bought' : 'Need 300 ©',
          },
          {
            id: 'syndicate_standing',
            label: 'Ask about Frontier Syndicate standing',
            tag: 'INFO',
          },
        ];
      case 'Frontier Scout':
        return [
          {
            id: 'planet_survey',
            label: 'Request orbital survey of local planets & moons',
            tag: 'INFO',
          },
          {
            id: 'constrictor_rumor',
            label: 'Ask about rumors of the stolen prototype "Constrictor"',
            tag: 'LORE',
          },
          {
            id: 'galactic_jump_lore',
            label: 'Ask about Galactic Hyperdrives and the Eight Galaxies',
            tag: 'LORE',
          },
        ];
    }
  }

  public selectOption(
    system: StarSystem,
    contactId: string,
    optionId: string
  ): { contact: StationContact; outcomeNote?: string } {
    const contacts = this.getStationContacts(system);
    const contact = contacts.find(c => c.id === contactId) || contacts[0];
    const ship = playerShipService.getShip();
    const commander = commanderService.getCommander();
    const profile = planetStationGenerator.getSystemProfile(system);

    const options = this.getOptionsForContact(contact, ship);
    const chosen = options.find(o => o.id === optionId);
    if (!chosen || chosen.disabled) {
      return { contact };
    }

    contact.messages.push({
      id: `pl_${Date.now()}_${Math.random()}`,
      speaker: commander.name,
      isPlayer: true,
      text: chosen.label,
      tone: 'neutral',
      timestamp: Date.now(),
    });

    let replyText = '';
    let tone: DialogueMessage['tone'] = 'neutral';
    let trustDelta = 3;
    let outcomeNote: string | undefined;

    switch (optionId) {
      case 'trade_tip': {
        const deals = marketService.getArbitrageOpportunities(system, ship.maxFuel);
        if (deals.length > 0) {
          const best = deals[0];
          replyText = `Hot tip off the freight manifest: buy ${best.commodity} here at ${best.buyPrice.toLocaleString()} © and haul it ${best.distanceLY.toFixed(1)} LY to ${best.sellSystemName}. Buyers there are paying ${best.sellPrice.toLocaleString()} © (+${best.profitPerUnit} ©/t profit).`;
          tone = 'tip';
        } else {
          replyText = `Margins are tight right now in nearby jump range. Try hauling High-Tech electronics to Agricultural worlds or Food Rations into Industrial hubs.`;
        }
        break;
      }
      case 'market_rumor': {
        const shocks = marketService.getSystemShocks(system);
        if (shocks.length > 0) {
          const s = shocks[0];
          replyText = `Word on the exchange floor: "${s.title}" — ${s.description}`;
          tone = 'tip';
        } else {
          replyText = `Local supply chains in ${system.name} are calm at the moment, though ${system.economy} stations always cycle prices when bulk haulers arrive.`;
        }
        break;
      }
      case 'buy_drink': {
        playerShipService.setShip({ ...ship, credits: ship.credits - 150 });
        ledgerService.record({
          systemId: system.id,
          systemName: system.name,
          type: 'OPS',
          category: 'SERVICES',
          creditDelta: -150,
          commodity: 'Lavian Brandy Round',
          detail: `Station Lounge (${contact.name})`,
          quantity: 1,
          pricePerUnit: 150,
          totalValue: 150,
        });
        commanderService.adjustFactionReputation('Free Traders Guild', 6);
        trustDelta = 15;
        contact.askedTopics.push('buy_drink');
        replyText = `Now that's proper spacer hospitality! I'll put a good word in with the Free Traders Guild dispatcher for you, Commander.`;
        tone = 'friendly';
        outcomeNote = '+6 Free Traders Guild Reputation';
        break;
      }
      case 'security_brief': {
        const sec = profile.primaryStation.securityLevel;
        const advice =
          sec < 35
            ? `Caution: ${system.name} is practically lawless (${sec}% security). Keep missiles armed and watch your scanner for pirate ambushes.`
            : sec < 70
            ? `Patrols maintain moderate order here (${sec}% security), though raiders still lurk near the outer lanes.`
            : `Viper squadrons patrol ${system.name} heavily (${sec}% security). Pirates rarely survive long near the Coriolis docking corridor.`;
        replyText = `${advice} Local governing authority: ${profile.primaryStation.faction}.`;
        tone = 'formal';
        break;
      }
      case 'report_pirates': {
        commanderService.adjustFactionReputation('GalCop Federal Authority', 5);
        trustDelta = 12;
        contact.askedTopics.push('report_pirates');
        replyText = `Navigation transponder logs received and archived. GalCop appreciates civic-minded pilots—your dossier has been updated.`;
        tone = 'friendly';
        outcomeNote = '+5 GalCop Federal Authority Reputation';
        break;
      }
      case 'legal_advice': {
        replyText = `Your current GalCop status is "${commander.legalStatus}" and your combat rating is "${commander.combatRating}" (${commander.kills.pirates} pirates eliminated). Destroying pirates pays automatic bounties, while assaulting traders or Vipers adds fines payable at any non-Anarchy station.`;
        tone = 'formal';
        break;
      }
      case 'black_market_intel': {
        replyText = `High-Tech and Anarchy ports pay absurd premiums for Narcotics and Hand Weapons. Just avoid buying contraband in Alliance or Democracy systems unless you enjoy paying customs fines.`;
        tone = 'tip';
        break;
      }
      case 'bribe_intel': {
        playerShipService.setShip({ ...ship, credits: ship.credits - 300 });
        ledgerService.record({
          systemId: system.id,
          systemName: system.name,
          type: 'OPS',
          category: 'SERVICES',
          creditDelta: -300,
          commodity: 'Syndicate Intel Bribe',
          detail: `Station Lounge (${contact.name})`,
          quantity: 1,
          pricePerUnit: 300,
          totalValue: 300,
        });
        commanderService.adjustFactionReputation('Frontier Syndicate', 8);
        trustDelta = 18;
        contact.askedTopics.push('bribe_intel');
        const deals = marketService.getArbitrageOpportunities(system, ship.maxFuel + 3);
        const topDeal = deals[0];
        replyText = topDeal
          ? `Pleasure doing business. Syndicate scouts clocked a spike for ${topDeal.commodity} over in ${topDeal.sellSystemName} (${topDeal.sellPrice.toLocaleString()} ©/t). Also, keep an eye on the Mission Board—Syndicate smuggling contracts pay double normal freight rates.`
          : `Credits cleared. Check the Marketplace Operations tab if you ever want to manipulate local prices—and keep an eye on Anarchy stations where SEC can't touch you.`;
        tone = 'tip';
        outcomeNote = '+8 Frontier Syndicate Reputation';
        break;
      }
      case 'syndicate_standing': {
        const rep = commander.factionReputation['Frontier Syndicate'] ?? 0;
        replyText =
          rep >= 20
            ? `Your name carries weight with the Syndicate (${rep} rep). Keep running off-ledger freight and doors stay open.`
            : rep <= -20
            ? `Careful, Commander. You've been hunting too many Syndicate-aligned raiders (${rep} rep). Watch your six in Anarchy space.`
            : `The Syndicate is neutral toward you (${rep} rep). Credits talk louder than badges out on the rim.`;
        tone = 'suspicious';
        break;
      }
      case 'planet_survey': {
        const primary = profile.planets[0];
        const names = profile.planets.map(p => `${p.name} (${p.type})`).join(', ');
        replyText = `${system.name} orbits a ${profile.starType} with ${profile.planets.length} charted worlds: ${names}. ${primary.name} alone carries deposits of ${primary.resources.join(' and ')} at ${primary.temperatureC}°C.`;
        tone = 'tip';
        break;
      }
      case 'constrictor_rumor': {
        const done = commander.completedStorylineSteps.includes('constrictor_hunt');
        replyText = done
          ? `Every bar from Lave to Riedquat is talking about how you brought down the rogue Constrictor prototype. GalCop Navy owes you a medal.`
          : `Whispers say an experimental heavy military fighter—codename "Constrictor"—was stolen from naval drydocks. Complete early Frontier Chronicles contracts on the Mission Board and GalCop Command may authorize you to hunt it down.`;
        tone = 'tip';
        break;
      }
      case 'galactic_jump_lore': {
        replyText = `Standard Frame Shift Drives only bridge nearby star systems. Equip a 2A Galactic Hyperdrive in Outfitting, and you can initiate a one-way intergalactic jump from the Galaxy Map to explore all Eight Galaxies.`;
        tone = 'neutral';
        break;
      }
    }

    contact.trust = Math.max(0, Math.min(100, contact.trust + trustDelta));
    contact.attitude = deriveAttitude(contact.trust);

    contact.messages.push({
      id: `npc_${Date.now()}_${Math.random()}`,
      speaker: contact.name,
      isPlayer: false,
      text: replyText,
      tone,
      timestamp: Date.now(),
    });

    return { contact, outcomeNote };
  }
}

export const conversationSystem = new ConversationSystem();
