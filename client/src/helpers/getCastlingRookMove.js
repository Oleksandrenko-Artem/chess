export const getCastlingRookMove = (
  previousPosition,
  nextPosition,
  kingMove,
) => {
  if (!kingMove) return null;

  const king = previousPosition?.[kingMove.fromRank]?.[kingMove.fromFile];
  if (!king?.endsWith("king")) return null;

  const kingColor = king.split("_")[0];
  const fileDirection = Math.sign(kingMove.toFile - kingMove.fromFile);
  if (Math.abs(kingMove.toFile - kingMove.fromFile) === 2) {
    const fromFile = fileDirection > 0 ? previousPosition.length - 1 : 0;
    const toFile = kingMove.toFile - fileDirection;
    return {
      fromRank: kingMove.fromRank,
      fromFile,
      toRank: kingMove.fromRank,
      toFile,
    };
  }

  for (let fromRank = 0; fromRank < previousPosition.length; fromRank += 1) {
    for (let fromFile = 0; fromFile < previousPosition.length; fromFile += 1) {
      const rook = previousPosition[fromRank]?.[fromFile];
      if (
        !rook?.startsWith(`${kingColor}_`) ||
        !(rook.endsWith("_rook") || rook.endsWith("_chariot")) ||
        nextPosition[fromRank]?.[fromFile] === rook
      ) {
        continue;
      }

      for (let toRank = 0; toRank < nextPosition.length; toRank += 1) {
        for (let toFile = 0; toFile < nextPosition.length; toFile += 1) {
          if (
            nextPosition[toRank]?.[toFile] === rook &&
            previousPosition[toRank]?.[toFile] !== rook
          ) {
            return { fromRank, fromFile, toRank, toFile };
          }
        }
      }
    }
  }

  return null;
};
