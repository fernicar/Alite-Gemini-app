

export interface StarSystem {
  id: number;
  galaxyIndex?: number;
  name: string;
  x: number;
  y: number;
  economy: 'Industrial' | 'Agricultural' | 'Mining' | 'High-Tech' | 'Refinery' | 'Tourism';
  government: 'Anarchy' | 'Feudal' | 'Corporate' | 'Democracy' | 'Alliance';
  description: string;
  techLevel: number;
  population: number;
  starType?: string;
  faction?: string;
  stationName?: string;
}

export type CommodityCategory = 'Consumer Goods' | 'Industrial Goods' | 'Raw Materials' | 'Technology' | 'Luxury' | 'Military';

export interface Commodity {
  name: string;
  category: CommodityCategory;
  basePrice: number;
  weight: number; // in tonnes
  illegal?: boolean;
}

export interface MarketGood {
  name: string;
  category: Commodity['category'];
  quantity: number;
  buyPrice: number;
  sellPrice: number;
  weight: number;
  basePrice?: number;
  trend?: 'BULLISH' | 'BEARISH' | 'STABLE';
  priceHistory?: number[];
  demandLevel?: number;
  supplyLevel?: number;
  illegal?: boolean;
}

export interface CargoItem {
  name: string;
  quantity: number;
  weight: number; // tonnes per unit
  avgPurchasePrice?: number;
}

export type EquipmentCategory = 'Weapon' | 'Ordnance' | 'Utility' | 'Core' | 'Optional';
export type ShipSlotType = 'CoreInternal' | 'OptionalInternal' | 'Hardpoint' | 'MissilePylon' | 'UtilityMount';

export interface EquipmentItem {
    id: string;
    name: string;
    category: EquipmentCategory;
    class: number; // E.g. 1-5
    rating: 'A' | 'B' | 'C' | 'D' | 'E';
    price: number;
    mass: number;
    powerDraw: number;
    compatibleSlotTypes: ShipSlotType[];
    minTechLevel?: number; // 1-based system Tech Level required to purchase (per Alite equipment.plist)
    consumable?: boolean; // Single-use or limited-charge equipment
    maxCharges?: number; // For multi-burst consumables like Retro Rockets
    incompatibleWith?: string[]; // Equipment IDs that cannot be equipped simultaneously
    description?: string;
    stats: {
        damage?: number;
        shieldStrength?: number;
        cargoIncrease?: number;
        powerGenerated?: number;
        rate?: number;
        fuelScoopRate?: number;
        dockingAssist?: boolean;
        galacticJump?: boolean;
        ecmCapable?: boolean;
        ecmJammer?: boolean;
        jumpBoost?: number;
        energyRechargeMultiplier?: number;
        escapeCapsule?: boolean;
        energyBomb?: boolean;
        retroRockets?: boolean;
        cloakingDevice?: boolean;
        isMiningLaser?: boolean;
        laserColor?: 'yellow' | 'blue' | 'green' | 'magenta';
        missileDamage?: number;
    };
}

export interface ShipSlot {
    type: ShipSlotType;
    size: number;
    equippedItem: EquipmentItem | null;
    chargesRemaining?: number;
}

export interface ShipSpec {
    manufacturer: string;
    class: 'Fighter' | 'Trader' | 'Explorer' | 'Multi-purpose' | 'Shuttle';
    hull: number;
    shields: number; // Base shields
    maxFuel: number;
    cargoCapacity: number; // Base cargo capacity
    maxEnergy: number; // Base energy from ship's built-in reactor
    speed: number;
    turnRate: number; // degrees per second
    acceleration: number;
    jumpRange: number;
    slots: { type: ShipSlotType; size: number }[];
    basePrice: number;
    mass: number;
    maxMissiles?: number;
    description?: string;
}

export interface ShipForSale {
    type: string;
    spec: ShipSpec;
    price: number;
}

export type AIState = 'IDLE' | 'PATROLLING' | 'TRAVEL_TO_STATION' | 'INTERCEPT' | 'DOGFIGHT' | 'FLEEING' | 'DOCKING';

export interface NPC {
  id: string;
  type: 'Pirate' | 'Trader' | 'Police' | 'Asteroid';
  shipType: string;
  hull: number;
  maxHull: number;
  shields: number;
  maxShields: number;
  position: { x: number; y: number; z: number };
  isHostile: boolean;
  aiState: AIState;
  velocity: { x: number; y: number; z: number };
  angle: number;
  targetId?: string;
  name?: string; // Add name for specific targets
  navigationTarget?: { x: number; y: number; z: number }; // For travelling logic
  bounty?: number;
  missiles?: number;
  hasEcm?: boolean;
}

export interface Celestial {
    id: string;
    type: 'Star' | 'Planet' | 'Station';
    name: string;
    position: { x: number; y: number; z: number };
    radius: number;
}


export interface Ship {
  name: string;
  type: string;
  hull: number; // Current hull
  maxHull: number;
  shields: number; // Current shields
  maxShields: number;
  fuel: number; // In light-years
  maxFuel: number;
  cargoCapacity: number; // in Tonnes
  cargo: CargoItem[];
  credits: number;
  basePrice: number;
  energy: number;
  maxEnergy: number;
  slots: ShipSlot[];
  position: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  angle: number; // degrees
  id: string;
  energyPips: { sys: number; eng: number; wep: number };
  missiles: number;
  maxMissiles: number;
  legalStatus: 'Clean' | 'Offender' | 'Fugitive' | 'Public Enemy';
}

export interface Salvage {
  id: string;
  contents: CargoItem;
  position: { x: number; y: number; z: number };
}

export interface Mission {
  id: string;
  title: string;
  description: string;
  type: 'Bounty' | 'Delivery' | 'Assassination' | 'Smuggling' | 'Survey' | 'Storyline';
  difficulty?: 'Easy' | 'Medium' | 'Hard' | 'Extreme';
  reward: number;
  reputationReward?: number;
  faction?: string;
  status: 'Available' | 'InProgress' | 'Completed' | 'Failed';
  
  // Mission Logic
  systemId: number; // The system where the mission takes place (or origin)
  targetName?: string; // For assassination
  targetShipType?: string; // For bounty/assassination
  requiredKills?: number; // For bounty
  currentKills?: number; // Progress
  cargoRequired?: CargoItem; // For delivery/smuggling
  destinationSystemId?: number; // Explicit destination if different from origin
  destinationSystemName?: string;
  storylineId?: string;
  storylineOrder?: number;
}

export interface PhysicsState {
    id: string;
    position: { x: number; y: number };
    velocity: { x: number; y: number };
    angle: number; // degrees
    angularVelocity: number; // degrees per second
    mass: number;
    thrust: number; // magnitude of forward/backward thrust (-1 to 1)
    turn: number;   // direction of turn (-1, 0, 1)
    maxSpeed: number;
    turnRate: number; // degrees per second
}

export interface Projectile {
  id: string;
  ownerId: string;
  position: { x: number; y: number; z: number };
  velocity: { x: number; y: number; z: number };
  angle: number;
  type: 'laser' | 'missile';
  damage: number;
  remainingLife: number; // in ms
  targetId?: string;
  color?: number;
  isMining?: boolean;
  ecmResistant?: boolean;
}

export interface VisualEffect {
  id: string;
  type: 'explosion' | 'shield_impact' | 'hull_impact' | 'energy_bomb' | 'ecm_pulse';
  position: { x: number; y: number; z: number };
  size: number;
  maxSize: number;
  remainingLife: number;
  maxLife: number;
  angle?: number;
}

export interface Vector2D {
  x: number;
  y: number;
}

export interface Vector3D {
  x: number;
  y: number;
  z: number;
}