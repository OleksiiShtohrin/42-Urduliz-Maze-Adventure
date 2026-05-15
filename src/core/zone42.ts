import { Position } from './types';

export const ZONE42_TEMPLATE = [
  '4#4#222',
  '4#4###2',
  '444#222',
  '##4#2##',
  '##4#222',
] as const;

export type Zone42Glyph = '4' | '2' | '#';

export function getZone42Glyph(
  x: number,
  y: number,
  zone: { x: number; y: number; width: number; height: number }
): Zone42Glyph | null {
  const localX = x - zone.x;
  const localY = y - zone.y;

  if (localX < 0 || localY < 0 || localX >= zone.width || localY >= zone.height) {
    return null;
  }

  return (ZONE42_TEMPLATE[localY]?.[localX] ?? null) as Zone42Glyph | null;
}

export function isZone42ReservedCell(
  x: number,
  y: number,
  zone: { x: number; y: number; width: number; height: number }
): boolean {
  const glyph = getZone42Glyph(x, y, zone);
  return glyph === '4' || glyph === '2';
}

export function getZone42ReservedCells(zone: { x: number; y: number; width: number; height: number }): Position[] {
  const reservedCells: Position[] = [];

  for (let localY = 0; localY < zone.height; localY++) {
    for (let localX = 0; localX < zone.width; localX++) {
      const glyph = ZONE42_TEMPLATE[localY]?.[localX] as Zone42Glyph | undefined;
      if (glyph === '4' || glyph === '2') {
        reservedCells.push({ x: zone.x + localX, y: zone.y + localY });
      }
    }
  }

  return reservedCells;
}