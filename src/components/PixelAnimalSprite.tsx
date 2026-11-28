import type { AnimalId } from '../shared/types.ts';

interface PixelAnimalSpriteProps {
  animalId: AnimalId;
  size?: number;
  flip?: boolean;
  anim?: 'idle' | 'attack-right' | 'attack-left' | 'hit' | 'none';
  className?: string;
}

type GridPalette = Record<string, string>;

interface SpriteBlueprint {
  palette: GridPalette;
  rows: string[]; // 16 rows of 16 chars; '.' is transparent
}

const SPRITES: Record<AnimalId, SpriteBlueprint> = {
  ant: {
    palette: {
      O: '#1A080C', // outline
      R: '#E11D48', // crimson carapace
      L: '#FB7185', // highlight
      G: '#22C55E', // emerald leaf
      D: '#15803D', // leaf vein
      W: '#FEF2F2', // eye shine
    },
    rows: [
      '......GGGG......',
      '....GGGGGGGG....',
      '...GGDDGGDDGG...',
      '...GGGGGGGGGG...',
      '....GGGGGGGG....',
      '..O..O....O..O..',
      '...O.RRRRRR.O...',
      '..ORRRLRRWRO....',
      '..ORRRRRRRRO....',
      '...OORRRROO.....',
      '....ORRRRRO.....',
      '..OORRRRRRROO...',
      '.O..ORRRRRO..O..',
      '.O..O.O.O.O..O..',
      '....O.....O.....',
      '................',
    ],
  },
  frog: {
    palette: {
      O: '#042F2E',
      C: '#06B6D4', // poison cyan
      B: '#22D3EE', // bright cyan
      N: '#0F172A', // dark spots
      Y: '#FACC15', // golden eye
      W: '#ECFEFF',
    },
    rows: [
      '................',
      '....OOO..OOO....',
      '...OYWO..OWYO...',
      '...OOOOCCOOOO...',
      '..OCBBBBBBBBCO..',
      '..OCBNNBBNNBCO..',
      '..OCCCCCCCCCCO..',
      '..OCNCCCCCCNO...',
      '...OCCBBBBCCO...',
      '..OOCCCCCCCCOO..',
      '.OCBCCCCCCCCBCO.',
      '.OC.OCC..CCO.CO.',
      '.O..OC....CO..O.',
      '...OO......OO...',
      '..OOO......OOO..',
      '................',
    ],
  },
  boa: {
    palette: {
      O: '#052E16',
      G: '#22C55E',
      L: '#86EFAC',
      D: '#15803D',
      Y: '#FBBF24',
      R: '#F43F5E',
    },
    rows: [
      '................',
      '.....OOOOOO.....',
      '....OGGGGGGO....',
      '...OGGYGGYGGO...',
      '...OGGGGGGGGO...',
      '....OORRRROO....',
      '......OGGO......',
      '....OOGLLGOO....',
      '...OGGDGGGDGO...',
      '..OGGDDDDDDGGO..',
      '..OGGGGGGGGGGO..',
      '..OODGGGGGGDOO..',
      '...OGGLLLLGGO...',
      '....OOGGGGOO....',
      '......OOOO......',
      '................',
    ],
  },
  toucan: {
    palette: {
      O: '#090D16',
      K: '#1E293B', // glossy black plumage
      Y: '#F59E0B', // mango bill
      M: '#FBBF24', // bright gold
      R: '#EF4444', // bill tip
      W: '#F8FAFC', // chest bib
      C: '#38BDF8', // eye ring
    },
    rows: [
      '................',
      '....OOOO........',
      '...OKKKKOOOOO...',
      '..OKCKKKYYYYRO..',
      '..OKWKKKMMMMRO..',
      '..OKKKKKYYYYRO..',
      '..OKWWKKOOOOO...',
      '..OKWWWKKO......',
      '..OKWWWKKKO.....',
      '..OKKKKKKKO.....',
      '..OKKKKKKKO.....',
      '...OKKKKKO......',
      '....OOKOO.......',
      '...OO...OO......',
      '..YY.....YY.....',
      '................',
    ],
  },
  otter: {
    palette: {
      O: '#0F172A',
      B: '#78350F', // rich river brown
      T: '#B45309', // warm coat
      C: '#FDE68A', // cream muzzle/chest
      A: '#38BDF8', // river ripple
      W: '#FFFFFF',
    },
    rows: [
      '................',
      '...OO....OO.....',
      '..OBBO..OBBO....',
      '..OBBBBBBBBO....',
      '..OBWBBBBWBO....',
      '..OBBCCCCBBO....',
      '...OBCCCCBO.....',
      '...OBTTTTBO.....',
      '..OBTTCCCTTBO...',
      '..OBTCCCCCTBO...',
      '..OBBBBBBBBBO...',
      '...OOBBBBOO.....',
      '..OBBO..OBBO....',
      '.AAAA....AAAA...',
      '..AAAAAAAAAAAA..',
      '................',
    ],
  },
  capybara: {
    palette: {
      O: '#271307',
      B: '#9A5B32', // warm coat
      L: '#C27D4E', // highlight
      D: '#6D3D1E', // muzzle/ears
      Y: '#FACC15', // yuzu/orange crown
      G: '#22C55E', // leaf
    },
    rows: [
      '......GG........',
      '.....YYYY.......',
      '....OYYYYO......',
      '..OO.OOOO.OO....',
      '.ODBOOOOOOBDO...',
      '.OBBBBBBBBBBO...',
      '.OBOBBBBBOBBO...',
      '.OBLLDDDDDDDO...',
      '.OBBBDDDDDDDO...',
      '..OBBBBBBBBBO...',
      '..OBLLLLLLLBO...',
      '..OBBBBBBBBBO...',
      '..OOBBOOBBOO....',
      '..OOBB..BBOO....',
      '..OOO....OOO....',
      '................',
    ],
  },
  eagle: {
    palette: {
      O: '#0F172A',
      W: '#F8FAFC', // snowy crest
      S: '#CBD5E1', // slate feather
      D: '#475569', // dark wing
      Y: '#FBBF24', // hooked beak & talons
      A: '#38BDF8', // fierce eye
    },
    rows: [
      '..O..OOOO..O....',
      '.OWOOWWWWOWWO...',
      '..OWWWWWWWWWO...',
      '..OWAWWSSYYYO...',
      '...OWWWSSYYO....',
      '..OODDDDDDDOO...',
      '.ODDDWWWWDDDDO..',
      '.ODDWWWWWWDDDO..',
      '.ODSWWWWWWSDO...',
      '..OODWWWWDOO....',
      '...ODDDDDDO.....',
      '....OO..OO......',
      '...OYY..YYO.....',
      '..YY......YY....',
      '................',
      '................',
    ],
  },
  jaguar: {
    palette: {
      O: '#1A0F04',
      G: '#F59E0B', // golden coat
      L: '#FDE047', // sunlit fur
      D: '#92400E', // rosette ring
      K: '#1C1917', // rosette core / nose
      E: '#22D3EE', // glowing predator eye
      W: '#FFFBEB', // fangs / muzzle
    },
    rows: [
      '..OO......OO....',
      '.OGGO....OGGO...',
      '.OGGGOOOOGGGO...',
      '.OGLGGGGGGGLGO..',
      '.OGKEGGGGGEKGO..',
      '.OGGGGGKKGGGGO..',
      '..OGGWWWWWWGO...',
      '..OGDWKWWKWDGO..',
      '.OGGDGGGGGGDGO..',
      '.OGGKDGGGGDKGO..',
      '.OGGGGGGGGGGGO..',
      '..OGGDGGGGDGO...',
      '..OGGOOOOOOGGO..',
      '..OGGO....OGGO..',
      '..OOO......OOO..',
      '................',
    ],
  },
};

export function PixelAnimalSprite({
  animalId,
  size = 96,
  flip = false,
  anim = 'idle',
  className = '',
}: PixelAnimalSpriteProps) {
  const blueprint = SPRITES[animalId] ?? SPRITES.ant;

  const animClass =
    anim === 'idle'
      ? 'anim-idle'
      : anim === 'attack-right'
        ? 'anim-attack-right'
        : anim === 'attack-left'
          ? 'anim-attack-left'
          : anim === 'hit'
            ? 'anim-hit'
            : '';

  return (
    <div
      className={`inline-flex items-center justify-center select-none ${animClass} ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        style={{ transform: flip ? 'scaleX(-1)' : undefined }}
        aria-hidden="true"
      >
        {blueprint.rows.map((row, y) =>
          row.split('').map((cell, x) => {
            if (cell === '.') return null;
            const fill = blueprint.palette[cell];
            if (!fill) return null;
            return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
          }),
        )}
      </svg>
    </div>
  );
}
