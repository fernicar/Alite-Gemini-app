import { Commodity } from '../types';

/**
 * Full 17-commodity Elite/Alite trade roster (preserving existing commodity names for save compatibility)
 */
export const COMMODITIES: Commodity[] = [
  { name: 'Food Rations', category: 'Consumer Goods', basePrice: 45, weight: 1 },
  { name: 'Water', category: 'Consumer Goods', basePrice: 20, weight: 1 },
  { name: 'Grain', category: 'Consumer Goods', basePrice: 35, weight: 1 },
  { name: 'Liquor', category: 'Consumer Goods', basePrice: 110, weight: 1 },
  { name: 'Polymers', category: 'Industrial Goods', basePrice: 120, weight: 1.5 },
  { name: 'Chemicals', category: 'Industrial Goods', basePrice: 165, weight: 1.5 },
  { name: 'Machine Parts', category: 'Industrial Goods', basePrice: 260, weight: 3 },
  { name: 'Robots', category: 'Industrial Goods', basePrice: 480, weight: 2 },
  { name: 'Ore', category: 'Raw Materials', basePrice: 75, weight: 2 },
  { name: 'Minerals', category: 'Raw Materials', basePrice: 95, weight: 2 },
  { name: 'Precious Metals', category: 'Raw Materials', basePrice: 520, weight: 0.5 },
  { name: 'Scrap Metal', category: 'Raw Materials', basePrice: 25, weight: 1 },
  { name: 'Microchips', category: 'Technology', basePrice: 680, weight: 0.5 },
  { name: 'Computers', category: 'Technology', basePrice: 890, weight: 1 },
  { name: 'AI Cores', category: 'Technology', basePrice: 1950, weight: 0.5 },
  { name: 'Luxury Goods', category: 'Luxury', basePrice: 1450, weight: 0.8 },
  { name: 'Narcotics', category: 'Luxury', basePrice: 2800, weight: 0.5, illegal: true },
  { name: 'Hand Weapons', category: 'Military', basePrice: 420, weight: 1.5, illegal: true },
  { name: 'Battle Armor', category: 'Military', basePrice: 1180, weight: 4 },
];