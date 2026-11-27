import type { CellOwner } from '../shared/types';

interface OrbClusterProps {
  owner: CellOwner;
  count: number;
  criticalMass: number;
  isNewPlacement?: boolean;
  isSwelling?: boolean;
  isConverted?: boolean;
}

export function OrbCluster({
  owner,
  count,
  criticalMass,
  isNewPlacement = false,
  isSwelling = false,
  isConverted = false,
}: OrbClusterProps) {
  if (owner === 0 || count <= 0) return null;

  const orbClass =
    owner === 1 ? 'orb-red' : owner === 2 ? 'orb-blue' : 'orb-green';
  const isNearCritical = count === criticalMass - 1;

  const clusterAnimClass = isSwelling
    ? 'animate-orb-swell'
    : isConverted
      ? 'animate-cell-convert'
      : isNewPlacement
        ? 'animate-orb-pop'
        : isNearCritical
          ? 'animate-critical-jitter'
          : '';

  // Single orb: centered
  if (count === 1) {
    return (
      <div className={`relative flex items-center justify-center w-full h-full ${clusterAnimClass}`}>
        <span
          className={`block w-[42%] aspect-square rounded-full ${orbClass}`}
          aria-hidden="true"
        />
      </div>
    );
  }

  // Two orbs: clearly separated diagonal/horizontal pair
  if (count === 2) {
    return (
      <div className={`relative w-full h-full ${clusterAnimClass}`}>
        <span
          className={`absolute top-[22%] left-[17%] w-[36%] aspect-square rounded-full ${orbClass}`}
          aria-hidden="true"
        />
        <span
          className={`absolute bottom-[22%] right-[17%] w-[36%] aspect-square rounded-full ${orbClass}`}
          aria-hidden="true"
        />
      </div>
    );
  }

  // Three orbs: crisp equilateral triangle arrangement so all 3 are unmistakably countable
  if (count === 3) {
    return (
      <div className={`relative w-full h-full ${clusterAnimClass}`}>
        <span
          className={`absolute top-[13%] left-1/2 -translate-x-1/2 w-[33%] aspect-square rounded-full ${orbClass}`}
          aria-hidden="true"
        />
        <span
          className={`absolute bottom-[15%] left-[15%] w-[33%] aspect-square rounded-full ${orbClass}`}
          aria-hidden="true"
        />
        <span
          className={`absolute bottom-[15%] right-[15%] w-[33%] aspect-square rounded-full ${orbClass}`}
          aria-hidden="true"
        />
      </div>
    );
  }

  // Four+ orbs (transiently visible during simultaneous wave overload before bursting)
  return (
    <div className={`relative w-full h-full ${clusterAnimClass}`}>
      <span
        className={`absolute top-[16%] left-[16%] w-[31%] aspect-square rounded-full ${orbClass}`}
        aria-hidden="true"
      />
      <span
        className={`absolute top-[16%] right-[16%] w-[31%] aspect-square rounded-full ${orbClass}`}
        aria-hidden="true"
      />
      <span
        className={`absolute bottom-[16%] left-[16%] w-[31%] aspect-square rounded-full ${orbClass}`}
        aria-hidden="true"
      />
      <span
        className={`absolute bottom-[16%] right-[16%] w-[31%] aspect-square rounded-full ${orbClass}`}
        aria-hidden="true"
      />
    </div>
  );
}
