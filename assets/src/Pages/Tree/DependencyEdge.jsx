import { BaseEdge } from '@xyflow/react';
import { dependencyPath } from './helpers/dependencyPath.mjs';

export default function DependencyEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, style, interactionWidth }) {
  return <BaseEdge
    id={id}
    path={dependencyPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })}
    style={style}
    interactionWidth={interactionWidth}
  />;
}
