export const getArrowGeometry = (start, end, boardSize) => {
  const startX = Number.parseFloat(start.x);
  const startY = Number.parseFloat(start.y);
  const endX = Number.parseFloat(end.x);
  const endY = Number.parseFloat(end.y);
  const deltaX = endX - startX;
  const deltaY = endY - startY;
  const distance = Math.hypot(deltaX, deltaY);

  if (distance === 0) return null;

  const inset = Math.min((100 / boardSize) * 0.33, distance / 2);
  const unitX = deltaX / distance;
  const unitY = deltaY / distance;
  const arrowStart = {
    x: startX + unitX * inset,
    y: startY + unitY * inset,
  };
  const arrowTip = {
    x: endX - unitX * inset,
    y: endY - unitY * inset,
  };
  const remainingLength = distance - inset * 2;
  const headLength = Math.min(
    (100 / boardSize) * 0.55,
    remainingLength * 0.95,
  );
  const strokeWidth = Math.min(5, (100 / boardSize) * 0.4);
  const baseCenter = {
    x: arrowTip.x - unitX * headLength,
    y: arrowTip.y - unitY * headLength,
  };
  const halfWidth = Math.min(
    (100 / boardSize) * 0.24,
    Math.max(strokeWidth / 2, headLength * 0.36),
  );
  const perpendicularX = -unitY;
  const perpendicularY = unitX;

  return {
    start: arrowStart,
    shaftEnd: baseCenter,
    strokeWidth,
    tip: arrowTip,
    headStart: {
      x: baseCenter.x + perpendicularX * halfWidth,
      y: baseCenter.y + perpendicularY * halfWidth,
    },
    headEnd: {
      x: baseCenter.x - perpendicularX * halfWidth,
      y: baseCenter.y - perpendicularY * halfWidth,
    },
  };
};
