import { getSmoothStepPath } from '@xyflow/react';

export function dependencyPath({ sourceX, sourceY, targetX, targetY }) {
  // React Flow's default 20 px offset on each end can reverse the route
  // when the visible gap between a parent and its children is under 40 px.
  const gap = Math.max(0, targetY - sourceY);
  return getSmoothStepPath({
    sourceX, sourceY, targetX, targetY,
    offset: Math.min(8, gap / 4),
    borderRadius: 6,
  })[0];
}
